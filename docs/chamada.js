// Chamada de voz entre os humanos: WebRTC em malha (cada um liga direto pra
// cada um). Os recados de conexão (SDP) passam pela sala. Sem "trickle": espera
// juntar os caminhos de rede e manda tudo numa mensagem só, que é mais robusto
// num canal de mensagens que pode atrasar ou trocar a ordem.

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];

function juntarCaminhos(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((ok) => {
    const ver = () => { if (pc.iceGatheringState === 'complete') fim(); };
    const fim = () => {
      clearTimeout(to);
      pc.removeEventListener('icegatheringstatechange', ver);
      ok();
    };
    // STUN fora do ar pode travar a coleta: depois de 3 s vai com o que tem.
    const to = setTimeout(fim, 3000);
    pc.addEventListener('icegatheringstatechange', ver);
  });
}

export class Chamada {
  // enviar(para, {sdp}) manda o recado pela sala; aoMudar() avisa a tela.
  constructor(meuId, enviar, aoMudar = () => {}) {
    this.meuId = meuId;
    this.enviar = enviar;
    this.aoMudar = aoMudar;
    this.pcs = new Map();
    this.stream = null;
  }

  usarMic(stream) {
    this.stream = stream;
  }

  estado(id) {
    return this.pcs.get(id)?.pc.connectionState || '';
  }

  // Chamado a cada sinal de presença de um humano. Quem tem o id menor liga;
  // o outro espera a oferta. Assim os dois nunca ligam ao mesmo tempo.
  conectar(id) {
    if (this.pcs.has(id) || this.meuId > id) return;
    const pc = this.novo(id);
    this.colocarAudio(pc);
    (async () => {
      await pc.setLocalDescription(await pc.createOffer());
      await juntarCaminhos(pc);
      if (this.pcs.get(id)?.pc === pc) this.enviar(id, { sdp: pc.localDescription.toJSON() });
    })().catch(() => this.remover(id));
  }

  async sinal(de, m) {
    const d = m.sdp;
    if (!d || typeof d.sdp !== 'string') return;
    if (d.type === 'offer') {
      if (this.meuId < de) return; // eu é que ligo pra ele; oferta fora de ordem
      this.remover(de); // oferta nova = ele reconectou: começa do zero
      const pc = this.novo(de);
      await pc.setRemoteDescription(d);
      this.colocarAudio(pc);
      await pc.setLocalDescription(await pc.createAnswer());
      await juntarCaminhos(pc);
      if (this.pcs.get(de)?.pc === pc) this.enviar(de, { sdp: pc.localDescription.toJSON() });
    } else if (d.type === 'answer') {
      const pc = this.pcs.get(de)?.pc;
      if (pc && pc.signalingState === 'have-local-offer') await pc.setRemoteDescription(d);
    }
  }

  novo(id) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const reg = { pc, audio: null };
    pc.ontrack = (e) => {
      if (!reg.audio) {
        reg.audio = document.createElement('audio');
        reg.audio.autoplay = true;
        document.body.append(reg.audio);
      }
      reg.audio.srcObject = e.streams[0] || new MediaStream([e.track]);
      reg.audio.play().catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') this.remover(id);
      this.aoMudar();
    };
    // Se não fechar a ligação em 25 s, desiste; o próximo sinal de presença tenta de novo.
    reg.vigia = setTimeout(() => {
      if (pc.connectionState !== 'connected') this.remover(id);
    }, 25000);
    this.pcs.set(id, reg);
    this.aoMudar();
    return pc;
  }

  colocarAudio(pc) {
    if (this.stream) {
      for (const tr of this.stream.getAudioTracks()) pc.addTrack(tr, this.stream);
    } else if (!pc.getTransceivers().length) {
      pc.addTransceiver('audio', { direction: 'recvonly' }); // sem microfone: só escuta
    }
  }

  remover(id) {
    const reg = this.pcs.get(id);
    if (!reg) return;
    this.pcs.delete(id);
    clearTimeout(reg.vigia);
    reg.pc.close();
    reg.audio?.remove();
    this.aoMudar();
  }

  fechar() {
    for (const id of [...this.pcs.keys()]) this.remover(id);
  }
}
