// Quanto os Muses de cada servidor falaram no mês, em segundos. Só o tempo, nunca o
// que foi dito. A voz natural (Full pago) tem limite por servidor, somando todos os
// Muses: passou, eles seguem na voz básica até o mês virar.
// O tempo é estimado pelo tamanho do texto, que é como o serviço de voz cobra
// (50 mil letras = 1 hora).
export const HORAS_NATURAL = 3;
const LETRAS_POR_S = 50000 / 3600;
const mesDe = (agora) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(agora).slice(0, 7);

export function usoDoMes(s, agora = Date.now()) {
  const u = s?.uso;
  return u?.mes === mesDe(agora) ? u : { mes: mesDe(agora), natural: 0, basica: 0 };
}
export const restaNatural = (s, agora) => Math.max(0, HORAS_NATURAL * 3600 - usoDoMes(s, agora).natural);

// Soma uma fala. Devolve true na hora em que a natural acabou (uma vez por mês).
export function somarFala(s, texto, natural, agora = Date.now()) {
  const u = (s.uso = usoDoMes(s, agora));
  u[natural ? 'natural' : 'basica'] += texto.length / LETRAS_POR_S;
  if (!natural || u.avisou || restaNatural(s, agora) > 0) return false;
  return (u.avisou = true);
}
