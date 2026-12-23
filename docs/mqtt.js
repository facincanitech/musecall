// Cliente MQTT 3.1.1 mínimo sobre WebSocket. A sala só precisa de conectar,
// assinar um tópico e publicar com QoS 0: ~100 linhas em vez de uma biblioteca
// de 300 KB. Funciona no navegador e no Node (que tem WebSocket nativo).

const enc = new TextEncoder();
const dec = new TextDecoder();

function junta(partes) {
  let n = 0;
  for (const p of partes) n += p.length;
  const out = new Uint8Array(n);
  let i = 0;
  for (const p of partes) { out.set(p, i); i += p.length; }
  return out;
}

// Texto MQTT: 2 bytes de tamanho + UTF-8.
function texto(s) {
  const b = enc.encode(s);
  return junta([new Uint8Array([b.length >> 8, b.length & 255]), b]);
}

// "Remaining length": inteiro de tamanho variável, 7 bits por byte.
function tamanho(n) {
  const out = [];
  do {
    let d = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) d |= 128;
    out.push(d);
  } while (n > 0);
  return new Uint8Array(out);
}

function pacote(tipo, ...corpo) {
  const c = junta(corpo);
  return junta([new Uint8Array([tipo]), tamanho(c.length), c]);
}

export class Mqtt {
  // aoReceber(bytes) a cada mensagem do tópico; aoMudar(ok) quando liga/cai.
  constructor(url, topico, aoReceber, aoMudar = () => {}) {
    this.url = url;
    this.topico = topico;
    this.aoReceber = aoReceber;
    this.aoMudar = aoMudar;
    this.ok = false;
    this.parado = false;
    this.espera = 1000;
    this.buf = new Uint8Array(0);
    this.conectar();
  }

  conectar() {
    if (this.parado) return;
    let ws;
    try {
      ws = new WebSocket(this.url, 'mqtt');
    } catch {
      return this.depois();
    }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      const id = 'mc' + Math.random().toString(36).slice(2, 12);
      // Sessão limpa (0x02), keepalive 30 s.
      ws.send(pacote(0x10, texto('MQTT'), new Uint8Array([4, 0x02, 0, 30]), texto(id)));
    };
    ws.onmessage = (e) => this.ler(new Uint8Array(e.data));
    ws.onclose = () => this.caiu();
    ws.onerror = () => {};
  }

  caiu() {
    clearInterval(this.ping);
    this.buf = new Uint8Array(0);
    if (this.ok) { this.ok = false; this.aoMudar(false); }
    this.depois();
  }

  // Reconecta com espera crescente (1 s, 2 s, 4 s... até 30 s).
  depois() {
    if (this.parado) return;
    setTimeout(() => this.conectar(), this.espera);
    this.espera = Math.min(this.espera * 2, 30000);
  }

  // Um quadro do WebSocket pode trazer meio pacote ou vários juntos.
  ler(bytes) {
    this.buf = this.buf.length ? junta([this.buf, bytes]) : bytes;
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      let n = 0, mult = 1, i = 1, d;
      do {
        if (i >= b.length) return;
        d = b[i++];
        n += (d & 127) * mult;
        mult *= 128;
      } while (d & 128);
      if (b.length < i + n) return;
      this.pacote(b[0], b.subarray(i, i + n));
      this.buf = b.slice(i + n);
    }
  }

  pacote(cab, corpo) {
    const tipo = cab >> 4;
    if (tipo === 2) { // CONNACK
      if (corpo[1] !== 0) return this.ws.close();
      this.ws.send(pacote(0x82, new Uint8Array([0, 1]), texto(this.topico), new Uint8Array([0])));
      this.ping = setInterval(() => this.ws.send(new Uint8Array([0xc0, 0])), 20000);
    } else if (tipo === 9) { // SUBACK: agora sim estamos na sala
      this.espera = 1000;
      this.ok = true;
      this.aoMudar(true);
    } else if (tipo === 3) { // PUBLISH
      const qos = (cab >> 1) & 3;
      const lt = (corpo[0] << 8) | corpo[1];
      const topico = dec.decode(corpo.subarray(2, 2 + lt));
      const ini = 2 + lt + (qos > 0 ? 2 : 0);
      if (topico === this.topico) this.aoReceber(corpo.slice(ini));
    }
  }

  publicar(bytes) {
    if (!this.ok) return false;
    this.ws.send(pacote(0x30, texto(this.topico), bytes));
    return true;
  }

  fechar() {
    this.parado = true;
    clearInterval(this.ping);
    try { this.ws.send(new Uint8Array([0xe0, 0])); this.ws.close(); } catch {}
  }
}
