/**
 * Serverless endpoint to fetch live GitHub contribution calendar data
 * for a given GitHub username (defaults to Anuj-uniyal).
 */
export default async function handler(req, res) {
  const rawUser = (req.query && req.query.user) || 'Anuj-uniyal';
  const user = String(rawUser).replace(/[^a-zA-Z0-9-]/g, '');

  if (!user) {
    return res.status(400).json({ error: 'Missing GitHub username' });
  }

  try {
    const response = await fetch(`https://github.com/users/${encodeURIComponent(user)}/contributions`, {
      headers: {
        'User-Agent': 'anuj-uniyal-portfolio',
        Accept: 'text/html'
      }
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'GitHub contributions fetch failed' });
    }

    const html = await response.text();
    const totalMatch = html.match(/([\d,]+)\s+contributions?\s+in\s+the\s+last\s+year/i);
    const total = totalMatch ? parseInt(totalMatch[1].replace(/,/g, ''), 10) : 0;

    const days = [];
    const cellRegex = /data-date="(\d{4}-\d{2}-\d{2})"[^>]*data-level="(\d)"/g;
    let match;
    while ((match = cellRegex.exec(html)) !== null) {
      days.push({
        date: match[1],
        level: parseInt(match[2], 10)
      });
    }

    // Sort chronologically so streak calculation is exact
    days.sort((a, b) => a.date.localeCompare(b.date));

    let activeDays = 0;
    let currentStreak = 0;
    let bestStreak = 0;
    let running = 0;

    for (const day of days) {
      if (day.level > 0) {
        activeDays += 1;
        running += 1;
        if (running > bestStreak) bestStreak = running;
      } else {
        running = 0;
      }
    }

    // Current streak walking backward from most recent day (allow today to be 0 if active yesterday)
    for (let i = days.length - 1; i >= 0; i -= 1) {
      if (days[i].level > 0) {
        currentStreak += 1;
      } else if (i === days.length - 1) {
        continue;
      } else {
        break;
      }
    }

    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
    return res.status(200).json({
      user,
      total,
      activeDays,
      currentStreak,
      bestStreak,
      days,
      fetchedAt: new Date().toISOString()
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal error' });
  }
}
