// Vozes dos Muses na call do Discord. São as vozes oficiais da Fish Audio (feitas
// por ela, não são clone de gente de verdade), no modelo grátis. Cada Muse
// ganha uma diferente; o dono troca quando quiser com /musecall-voz.
// "edge" é a voz de sempre (Microsoft Edge): mais rápida, igual pra todos.
// g: gênero da voz (a reserva do Edge usa uma do mesmo gênero).

export const VOZES = {
  pt: [
    { id: 'rafael', nome: 'Rafael', ref: '0ffee1af32254090b3630823baade12b', g: 'm', jeito: 'jovem, clara e segura' },
    { id: 'samuel', nome: 'Samuel', ref: 'b3a986e628a2415796b56c34479f3bc5', g: 'm', jeito: 'jovem, calma e suave' },
    { id: 'caio', nome: 'Caio', ref: '2607a41f6f0c4a8bb12cae5f84e1fc64', g: 'm', jeito: 'jovem, leve e brincalhona' },
    { id: 'andre', nome: 'André', ref: '98829894c10249a3bc3918f20d718858', g: 'm', jeito: '40 e poucos, calorosa e tranquila' },
    { id: 'marcelo', nome: 'Marcelo', ref: '0a51cbb085be4933b620ab9bfa6964ca', g: 'm', jeito: '40 e tantos, calma e suave' },
    { id: 'otavio', nome: 'Otávio', ref: '7867cd0921824c0fafad69768d111b96', g: 'm', jeito: '50 e poucos, grave e calorosa' },
    { id: 'renato', nome: 'Renato', ref: '5bbb2dc9f1234230879f95319da865b1', g: 'm', jeito: 'sotaque baiano, grave e tranquila' },
    { id: 'ricardo', nome: 'Ricardo', ref: 'add7bcb8d3c8423bbfa152ca232aad6e', g: 'm', jeito: 'de professor, clara e séria' },
    { id: 'beatriz', nome: 'Beatriz', ref: '0e26d2df0d0848e3b34099bfb55fd6ea', g: 'f', jeito: 'jovem, clara e segura' },
    { id: 'leticia', nome: 'Letícia', ref: 'b3c060cc41544a7da94a2c487647c902', g: 'f', jeito: 'jovem, suave e calorosa' },
    { id: 'juliana', nome: 'Juliana', ref: '1fc4379203314257aaedbb7c6ab565bb', g: 'f', jeito: 'jovem, clara e simpática' },
    { id: 'gabriela', nome: 'Gabriela', ref: '41a01ccb81e348e1941f9cea9e814120', g: 'f', jeito: 'jovem, calma e gentil' },
    { id: 'luana', nome: 'Luana', ref: '968b64e4dba04c589d1dfff3e47b1b6c', g: 'f', jeito: 'jovem, suave e gentil' },
    { id: 'heloisa', nome: 'Heloísa', ref: '53500370ae024ce6ad6c96ad27ef9b3a', g: 'f', jeito: '50 e poucos, calma e calorosa' },
    { id: 'sonia', nome: 'Sônia', ref: '7482bb8c005146d89e9b09266e6a56b8', g: 'f', jeito: '50 e tantos, alegre e animada' },
  ],
  en: [
    { id: 'adrian', nome: 'Adrian', ref: 'bf322df2096a46f18c579d0baa36f41d', g: 'm', jeito: 'middle-aged' },
    { id: 'ethan', nome: 'Ethan', ref: '536d3a5e000945adb7038665781a4aca', g: 'm', jeito: 'middle-aged' },
    { id: 'cody', nome: 'Cody', ref: 'f663fef9788d4ac0a6bfe36f1b3c871f', g: 'm', jeito: 'young' },
    { id: 'sawyer', nome: 'Sawyer', ref: 'fa4c9eb3dccc4806b382b40d61c6b10a', g: 'm', jeito: 'American' },
    { id: 'caleb', nome: 'Caleb', ref: '274434b3256f4e4cb35f8fc9fd54c1b8', g: 'm', jeito: 'middle-aged, American' },
    { id: 'jordan', nome: 'Jordan', ref: '79d0bd3e4e5444b18f7b6d89b5927bf1', g: 'm', jeito: 'older' },
    { id: 'sarah', nome: 'Sarah', ref: '933563129e564b19a115bedd57b7406a', g: 'f', jeito: 'young' },
    { id: 'sheila', nome: 'Sheila', ref: 'f3a2b90078d54a65af4b95f63bc7798e', g: 'f', jeito: 'young, American' },
    { id: 'hannah', nome: 'Hannah', ref: '9a9cf47702da476aa4629e2506d4a857', g: 'f', jeito: 'middle-aged' },
    { id: 'laura', nome: 'Laura', ref: 'e3cd384158934cc9a01029cd7d278634', g: 'f', jeito: 'middle-aged' },
    { id: 'sophia', nome: 'Sophia', ref: '0efe38923c0b445ab09382e851ae1e30', g: 'f', jeito: 'British' },
  ],
  es: [
    { id: 'rodrigo', nome: 'Rodrigo', ref: 'ec0718028a2445fb9be8e8bfb56a0150', g: 'm', jeito: 'joven, mexicano' },
    { id: 'andres', nome: 'Andrés', ref: 'd85aae3c4f4d4c70860997c27554f533', g: 'm', jeito: 'masculina' },
    { id: 'julian', nome: 'Julián', ref: 'de3042eb048a4d37baf2e61d10183e23', g: 'm', jeito: 'joven' },
    { id: 'pablo', nome: 'Pablo', ref: '1bd666ea8ada44c789e0fec21cf78f33', g: 'm', jeito: 'joven, de España' },
    { id: 'javier', nome: 'Javier', ref: 'b8623413606443d5b15cdb4c35ad3c9a', g: 'm', jeito: 'mediana edad, de España' },
    { id: 'paula', nome: 'Paula', ref: '28d27dadce5a41a68565c7d20ff43988', g: 'f', jeito: 'femenina' },
    { id: 'isabela', nome: 'Isabela', ref: 'fb9d5855f185451983404deb10788ad4', g: 'f', jeito: 'joven' },
    { id: 'elena', nome: 'Elena', ref: '566359628f6a4d5fabf902f6f64ecec1', g: 'f', jeito: 'femenina' },
    { id: 'carmen', nome: 'Carmen', ref: '3f065d660212478a9c697fa965b4d098', g: 'f', jeito: 'joven, de España' },
  ],
};

export const EDGE = { id: 'edge', nome: 'Edge', ref: null, g: 'm' };

const todas = new Map([...Object.values(VOZES).flat(), EDGE].map((v) => [v.id, v]));
export const acharVoz = (id) => todas.get(id) || null;

// Lista pro /musecall-voz: as do idioma do servidor primeiro, depois as outras.
export function opcoesDeVoz(lang) {
  const primeiro = VOZES[lang] ? lang : 'pt';
  return [...VOZES[primeiro], ...Object.entries(VOZES).filter(([l]) => l !== primeiro).flatMap(([, v]) => v), EDGE];
}

// Número estável de um texto (a mesma chave cai sempre na mesma voz).
function numero(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h;
}

// Voz automática: Muse é masculino, então uma das vozes masculinas do idioma,
// sempre a mesma pro mesmo Muse e, se der, diferente das que já estão na call.
export function vozAuto(lang, chave, ocupadas = new Set()) {
  const lista = (VOZES[lang] || VOZES.pt).filter((v) => v.g === 'm');
  const ini = numero(chave) % lista.length;
  for (let k = 0; k < lista.length; k++) {
    const v = lista[(ini + k) % lista.length];
    if (!ocupadas.has(v.id)) return v;
  }
  return lista[ini];
}

// A voz de um Muse nesta call. vozDe: Map Muse -> id da voz (a da call);
// escolhida: o id que o dono escolheu com /musecall-voz (ou nada).
export function vozDaCall(lang, vozDe, chave, escolhida) {
  const dele = acharVoz(escolhida);
  if (dele) { vozDe.set(chave, dele.id); return dele; }
  const ja = acharVoz(vozDe.get(chave));
  if (ja) return ja;
  const ocupadas = new Set([...vozDe.entries()].filter(([k]) => k !== chave).map(([, v]) => v));
  const voz = vozAuto(lang, chave, ocupadas);
  vozDe.set(chave, voz.id);
  return voz;
}

// A reserva de um Muse nesta call: o número da voz do Edge pra quando a Fish
// falha, diferente da dos outros do mesmo gênero. reservas: Map Muse -> { g, n }.
export function reservaDaCall(reservas, chave, g) {
  const ja = reservas.get(chave);
  if (ja?.g === g) return ja.n;
  const usadas = new Set([...reservas].filter(([k, r]) => k !== chave && r.g === g).map(([, r]) => r.n));
  let n = 0;
  while (usadas.has(n)) n++;
  reservas.set(chave, { g, n });
  return n;
}

// Qual anúncio: 'nome' ("Faísca falando"), sempre que dá. De quem ele é só
// quando precisa: sem nome próprio ('dono': "Muse de André falando") ou com
// xará na call ('completo': "Faísca, Muse de André, falando").
export function tipoDeAnuncio(temNome, xara) {
  if (!temNome) return 'dono';
  return xara ? 'completo' : 'nome';
}
