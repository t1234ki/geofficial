// ─── about.js — GEOSOC UCC ────────────────────────────────────────────────────
// Add these 3 lines before </body> in about.html:
//   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//   <script src="../js/supabase.js"></script>
//   <script src="../js/about.js"></script>
// ─────────────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  loadAboutStats();
});

async function loadAboutStats() {
  const stats = [
    ['about-stat-executives', sb.from('executives').select('id', { count: 'exact', head: true }).eq('is_active', true)],
    ['about-stat-events', sb.from('events').select('id', { count: 'exact', head: true })],
    ['about-stat-resources', sb.from('resources').select('id', { count: 'exact', head: true })]
  ];
  const results = await Promise.all(stats.map(([, query]) => query));
  results.forEach((result, index) => {
    const element = document.getElementById(stats[index][0]);
    if (result.error) {
      element.textContent = '—';
      console.error(`Could not load ${stats[index][0]} statistic:`, result.error.message);
      return;
    }
    element.textContent = result.count ?? 0;
  });
}
