// Mi conexión: tu IP pública y qué ve internet de tu router. Más la explicación de por qué
// el iPhone no puede listar los dispositivos de la red, y cómo hacerlo desde la compu.
import { $, esc, pedirJSON, cargando, error, comando } from './util.js';
import { infoIP } from './mod-ip.js';

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Mi conexión</h2>
      <p class="ayuda">Tu IP pública (la de tu router), quién es tu proveedor y si tu router tiene puertos abiertos hacia internet. Si estás con VPN, vas a ver la IP de la VPN.</p>
      <button id="c-ver">Analizar mi conexión</button>
      <div id="c-res"></div>
    </section>
    <section class="tarjeta">
      <h2>Dispositivos en mi red</h2>
      <p class="ayuda">Desde una web (y en el iPhone, desde cualquier app que no sea nativa) no se puede escanear la red local: Apple lo bloquea. Dos caminos:</p>
      <h3>En el iPhone</h3>
      <p class="ayuda">La app gratis <b>Fing</b> lista los dispositivos conectados a tu WiFi con nombre y fabricante, y avisa cuando aparece uno nuevo.</p>
      <a class="boton sec chico" target="_blank" rel="noopener noreferrer" href="https://www.fing.com/">Fing ↗</a>
      <h3>Desde la compu (nmap)</h3>
      <p class="ayuda">Cambiá el rango por el de tu red (lo ves con <code>ipconfig</code> en Windows o <code>ip a</code> en Arch). En Windows, abrí la terminal como administrador para ver las MAC.</p>
      ${comando('nmap -sn 192.168.1.0/24', 'Quién está conectado (descubrimiento, sin escanear puertos)')}
      ${comando('nmap -sS -sV --top-ports 100 -T4 192.168.1.0/24', 'Puertos y servicios de cada dispositivo')}
      ${comando('arp -a', 'Tabla ARP: dispositivos con los que tu compu habló hace poco (Windows)')}
      ${comando('sudo arp-scan -l', 'Escaneo ARP rápido con fabricante (Arch: sudo pacman -S arp-scan)')}
    </section>`;

  $('#c-ver').onclick = async () => {
    const res = $('#c-res');
    res.innerHTML = cargando();
    try {
      const { datos } = await pedirJSON('https://ipwho.is/');
      if (!datos?.ip) throw new Error('No se pudo averiguar tu IP');
      const zonaIP = datos.timezone?.id;
      const zonaCelu = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const vpn = zonaIP && zonaCelu && zonaIP !== zonaCelu;
      const html = (vpn ? `<div class="alerta">El huso horario de tu IP (${esc(zonaIP)}) no coincide con el de tu celu (${esc(zonaCelu)}): probablemente estés con VPN o proxy.</div>` : '')
        + await infoIP(datos.ip);
      if (!document.contains(res)) return; // saliste de la vista mientras cargaba
      res.innerHTML = html;
    } catch (e) {
      if (document.contains(res)) res.innerHTML = error(e.message);
    }
  };
}
