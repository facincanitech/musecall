// Canal de mensagens pelo Supabase Realtime (broadcast). Vai pela porta 443, a
// mesma de qualquer site, então passa em rede que bloqueia as portas do MQTT
// (como a do navegador na nuvem dos Muses). Protocolo Phoenix, sem biblioteca.
// Mesma cara do Mqtt: publicar(bytes), ok, fechar().

const ENDERECO = 'wss://jhajxlrqhaehprgxqtos.supabase.co/realtime/v1/websocket';
// Chave "publishable": é feita pra ficar no navegador. A secreta nunca vem pra cá.
const CHAVE = 'sb_publishable_FYoK9zJ0UWm_M_i8LprnKw_yR7pXtxQ';

// Base64 em pedaços: String.fromCharCode(...bytes) estoura a pilha com mensagem grande.
function paraB64(b) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

function deB64(s) {
  const bin = atob(s);
  const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return b;
}

export class Supa {
  constructor(topico, aoReceber, aoMudar = () => {}) {
    this.topico = 'realtime:' + topico;
    this.aoReceber = aoReceber;
    this.aoMudar = aoMudar;
    this.ok = false;
    this.parado = false;
    this.espera = 1000;
    this.ref = 0;
    this.conectar();
  }

  mandar(topic, event, payload) {
    const ref = String(++this.ref);
    this.ws.send(JSON.stringify({ topic, event, payload, ref, join_ref: this.joinRef }));
    return ref;
  }

  conectar() {
    if (this.parado) return;
    let ws;
    try {
      ws = new WebSocket(`${ENDERECO}?apikey=${CHAVE}&vsn=1.0.0`);
    } catch {
      return this.depois();
    }
    this.ws = ws;
    ws.onopen = () => {
      this.joinRef = String(++this.ref);
      ws.send(JSON.stringify({
        topic: this.topico,
        event: 'phx_join',
        payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } },
        ref: this.joinRef,
        join_ref: this.joinRef,
      }));
      // Sem batimento a cada 25 s o servidor derruba a conexão.
      this.batida = setInterval(() => this.mandar('phoenix', 'heartbeat', {}), 25000);
    };
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.event === 'phx_reply' && m.ref === this.joinRef) {
        if (m.payload?.status === 'ok') {
          this.espera = 1000;
          this.ok = true;
          this.aoMudar(true);
        } else {
          ws.close(); // recusou a entrada no canal: tenta de novo mais tarde
        }
      } else if (m.event === 'broadcast' && m.topic === this.topico) {
        const d = m.payload?.payload?.d;
        if (typeof d === 'string') {
          try { this.aoReceber(deB64(d)); } catch {}
        }
      } else if (m.event === 'phx_error' || m.event === 'phx_close') {
        if (m.topic === this.topico) ws.close();
      }
    };
    ws.onclose = () => this.caiu();
    ws.onerror = () => {};
  }

  caiu() {
    clearInterval(this.batida);
    if (this.ok) { this.ok = false; this.aoMudar(false); }
    this.depois();
  }

  depois() {
    if (this.parado) return;
    setTimeout(() => this.conectar(), this.espera);
    this.espera = Math.min(this.espera * 2, 30000);
  }

  publicar(bytes) {
    if (!this.ok) return false;
    this.mandar(this.topico, 'broadcast', { type: 'broadcast', event: 'm', payload: { d: paraB64(bytes) } });
    return true;
  }

  fechar() {
    this.parado = true;
    clearInterval(this.batida);
    try { this.ws.close(); } catch {}
  }
}
