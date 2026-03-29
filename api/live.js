const API_KEY = "44c475f3ea2e0173446ba351e96206eb";

function teamPower(name) {
  const n = String(name || '').toLowerCase();
  const strong = ['lakers','celtics','bucks','nuggets','warriors','real madrid','barcelona','fenerbahce','olympiacos','panathinaikos','flamengo','franca'];
  const medium = ['knicks','heat','suns','maccabi','partizan','anadolu efes','minas','bauru'];
  if (strong.some(x => n.includes(x))) return 5;
  if (medium.some(x => n.includes(x))) return 4;
  return 3;
}
function mapStatusToPeriod(statusLong, statusShort, periodCurrent) {
  const s = String(statusShort || '').toUpperCase();
  const l = String(statusLong || '').toUpperCase();
  const p = Number(periodCurrent) || 1;
  if (l.includes('OVERTIME') || s.includes('OT')) return 'OT';
  if (p === 1) return 'Q1';
  if (p === 2) return 'Q2';
  if (p === 3) return 'Q3';
  if (p >= 4) return 'Q4';
  return 'Q1';
}
function inferGameMinutes(leagueName, country) {
  const txt = `${leagueName||''} ${country||''}`.toLowerCase();
  return txt.includes('nba') ? 48 : 40;
}
function parseElapsed(timer, periodCurrent, leagueName, country) {
  const totalMinutes = inferGameMinutes(leagueName, country);
  const periodLen = totalMinutes === 48 ? 12 : 10;
  const p = Number(periodCurrent) || 1;
  let elapsedInPeriod = periodLen / 2;
  if (typeof timer === 'string' && timer.includes(':')) {
    const [mm, ss] = timer.split(':').map(v => Number(v) || 0);
    const remaining = mm + (ss / 60);
    elapsedInPeriod = Math.max(0, periodLen - remaining);
  }
  return { elapsedInPeriod, totalMinutes, periodNum: p };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=40');
  try {
    const response = await fetch('https://v1.basketball.api-sports.io/games?live=all', {
      headers: { 'x-apisports-key': API_KEY }
    });
    if (!response.ok) throw new Error('API-BASKETBALL falhou');
    const data = await response.json();

    const games = (data.response || []).map(g => {
      const league = g?.league?.name || 'Liga';
      const country = g?.country?.name || '';
      const home = g?.teams?.home?.name || 'Casa';
      const away = g?.teams?.away?.name || 'Fora';
      const homeScore = g?.scores?.home?.total ?? g?.scores?.home?.points ?? 0;
      const awayScore = g?.scores?.away?.total ?? g?.scores?.away?.points ?? 0;
      const periodCurrent = g?.periods?.current ?? g?.status?.period ?? 1;
      const statusLong = g?.status?.long || '';
      const statusShort = g?.status?.short || '';
      const timer = g?.status?.timer || g?.status?.clock || '';
      const parsed = parseElapsed(timer, periodCurrent, league, country);

      return {
        league, country, home, away, homeScore, awayScore,
        periodNum: parsed.periodNum,
        periodLabel: mapStatusToPeriod(statusLong, statusShort, parsed.periodNum),
        elapsedInPeriod: parsed.elapsedInPeriod,
        totalMinutes: parsed.totalMinutes,
        homeStrength: teamPower(home),
        awayStrength: teamPower(away)
      };
    }).filter(g => g.home && g.away);

    res.status(200).json({
      source: 'API-BASKETBALL',
      modeColor: games.length ? 'green' : 'yellow',
      notice: games.length ? `Leitura ao vivo carregada. ${games.length} jogo(s).` : 'Nenhum jogo ao vivo encontrado agora.',
      games
    });
  } catch {
    res.status(200).json({
      source: 'Erro',
      modeColor: 'red',
      notice: 'Falha ao consultar a API-BASKETBALL.',
      games: []
    });
  }
}
