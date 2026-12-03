// Perfil real de un usuario de GitHub (API pública, con CORS): nombre, ubicación,
// bio, repos y el mail si lo dejó público. Investigación de verdad, no "existe/no existe".
import { $, esc, urlSegura, cargando, error, fecha } from './util.js';

const valido = u => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(u);

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Perfil de GitHub</h2>
      <p class="ayuda">Traé el perfil público real de un usuario de GitHub. Muchos devs dejan ahí su nombre, ubicación y hasta el mail.</p>
      <div class="fila">
        <input id="g-u" type="search" placeholder="usuario" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
        <button id="g-ir">Ver</button>
      </div>
      <div id="g-res"></div>
    </section>`;
  const ir = () => ver($('#g-u').value.trim().replace(/^@/, ''));
  $('#g-ir').onclick = ir;
  $('#g-u').addEventListener('keydown', e => { if (e.key === 'Enter') ir(); });
}

async function ver(u) {
  const res = $('#g-res');
  if (!valido(u)) { res.innerHTML = error('Usuario de GitHub inválido.'); return; }
  res.innerHTML = cargando();
  try {
    const r = await fetch(`https://api.github.com/users/${encodeURIComponent(u)}`);
    if (r.status === 404) { res.innerHTML = '<div class="alerta">No existe un usuario con ese nombre en GitHub.</div>'; return; }
    if (r.status === 403) { res.innerHTML = error('GitHub limitó las consultas (60 por hora sin cuenta). Probá más tarde.'); return; }
    if (!r.ok) throw new Error(`GitHub respondió ${r.status}`);
    const d = await r.json();
    const kv = [];
    if (d.name) kv.push(['Nombre', esc(d.name)]);
    kv.push(['Usuario', `@${esc(d.login)} · id ${esc(d.id)}`]);
    if (d.company) kv.push(['Empresa', esc(d.company)]);
    if (d.location) kv.push(['Ubicación', esc(d.location)]);
    if (d.email) kv.push(['Mail (público)', esc(d.email)]);
    if (d.blog) kv.push(['Sitio', `<a target="_blank" rel="noopener noreferrer" href="${esc(urlSegura(d.blog.startsWith('http') ? d.blog : 'https://' + d.blog))}">${esc(d.blog)}</a>`]);
    if (d.twitter_username) kv.push(['Twitter/X', `@${esc(d.twitter_username)}`]);
    kv.push(['Repos', esc(d.public_repos)]);
    kv.push(['Seguidores', `${esc(d.followers)} · sigue a ${esc(d.following)}`]);
    kv.push(['En GitHub desde', fecha(d.created_at)]);
    res.innerHTML = `
      <div style="display:flex;gap:12px;align-items:center;margin-top:12px">
        <img src="${esc(urlSegura(d.avatar_url))}" alt="" style="width:64px;height:64px;border-radius:12px;border:1px solid var(--borde)">
        <div><b>${esc(d.name || d.login)}</b>${d.bio ? `<br><span class="tenue">${esc(d.bio)}</span>` : ''}</div>
      </div>
      <dl class="kv" style="margin-top:12px">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      <div class="botones"><a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="https://github.com/${encodeURIComponent(u)}">Abrir perfil ↗</a></div>
      <div id="g-repos"><p class="tenue" style="margin-top:12px"><span class="cargando"></span> Repos recientes…</p></div>`;
    try {
      const rr = await fetch(`https://api.github.com/users/${encodeURIComponent(u)}/repos?sort=pushed&per_page=5`);
      const g = $('#g-repos');
      if (!g) return;
      if (rr.ok) {
        const repos = await rr.json();
        g.innerHTML = repos.length
          ? `<h3>Repos recientes</h3><ul class="lista">${repos.map(x => `<li><span class="crece">${esc(x.name)}${x.language ? ` <span class="tenue">· ${esc(x.language)}</span>` : ''}${x.description ? `<small>${esc(x.description)}</small>` : ''}</span>${x.stargazers_count ? `<span class="etiqueta info">★ ${esc(x.stargazers_count)}</span>` : ''}<a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="${esc(urlSegura(x.html_url))}">Abrir</a></li>`).join('')}</ul>`
          : '';
      } else { g.innerHTML = ''; }
    } catch { const g = $('#g-repos'); if (g) g.innerHTML = ''; }
  } catch (e) {
    res.innerHTML = error(e.message);
  }
}
