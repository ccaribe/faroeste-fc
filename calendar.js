// Calendário de jogos de 2027. tipo: camp (campeonato), copa, semjogo, ferias, evento (sem data).
var MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

var CALENDARIO_2027 = [
  ['2027-01-10', 'camp', 'Campeonato 1'], ['2027-01-17', 'camp', 'Campeonato 2'],
  ['2027-01-24', 'camp', 'Campeonato 3'], ['2027-01-31', 'camp', 'Campeonato 4'],

  ['2027-02-07', 'copa', 'COPA', 'Carnaval dias 08/02, 09/02 e 10/02'],
  ['2027-02-14', 'camp', 'Campeonato 5'], ['2027-02-21', 'camp', 'Campeonato 6'], ['2027-02-28', 'camp', 'Campeonato 7'],

  ['2027-03-07', 'camp', 'Campeonato 8'], ['2027-03-14', 'camp', 'Campeonato 9'], ['2027-03-21', 'camp', 'Campeonato 10'],
  ['2027-03-28', 'copa', 'COPA', 'Feriado sexta-feira santa, dia 26/03, e Páscoa'],

  ['2027-04-04', 'camp', 'Campeonato 11'], ['2027-04-11', 'camp', 'Campeonato 12'],
  ['2027-04-18', 'camp', 'Campeonato 13'], ['2027-04-25', 'camp', 'Campeonato 14'],

  ['2027-05-02', 'camp', 'Campeonato 15'], ['2027-05-09', 'semjogo', 'COPA / SEM JOGO', 'Dia das mães'],
  ['2027-05-16', 'camp', 'Campeonato 16'], ['2027-05-23', 'camp', 'Campeonato 17'],
  ['2027-05-30', 'camp', 'Campeonato 18', 'Feriado corpus christi na quinta-feira, dia 27/05'],

  ['2027-06-06', 'camp', 'Campeonato 19'], ['2027-06-13', 'camp', 'Campeonato 20'],
  ['2027-06-20', 'camp', 'Campeonato 21'], ['2027-06-27', 'camp', 'Campeonato 22'],

  ['2027-07-04', 'camp', 'Campeonato 23'],
  ['2027-07-11', 'camp', 'Campeonato 24', 'Feriado revolução constitucionalista na sexta-feira, dia 09/07'],
  ['2027-07-18', 'camp', 'Campeonato 25'], ['2027-07-25', 'camp', 'Campeonato 26'],

  ['2027-08-01', 'camp', 'Campeonato 27'], ['2027-08-08', 'semjogo', 'COPA / SEM JOGO', 'Dia dos pais'],
  ['2027-08-15', 'camp', 'Campeonato 28'], ['2027-08-22', 'camp', 'Campeonato 29'], ['2027-08-29', 'camp', 'Campeonato 30'],

  ['2027-09-05', 'camp', 'Campeonato 31', 'Feriado independência do Brasil na terça-feira seguinte, dia 07/09'],
  ['2027-09-12', 'camp', 'Campeonato 32'], ['2027-09-19', 'camp', 'Campeonato 33'], ['2027-09-26', 'camp', 'Campeonato 34'],

  ['2027-10-03', 'camp', 'Campeonato 35'],
  ['2027-10-10', 'camp', 'Campeonato 36', 'Feriado dia das crianças/Nossa Senhora na terça-feira seguinte, dia 12/10'],
  ['2027-10-17', 'camp', 'Campeonato 37'], ['2027-10-24', 'camp', 'Campeonato 38'],
  ['2027-10-31', 'camp', 'Campeonato 39', 'Feriado finados na terça-feira seguinte, dia 02/11'],

  ['2027-11-07', 'camp', 'Campeonato 40'],
  ['2027-11-14', 'camp', 'Campeonato 41', 'Feriado proclamação da república na segunda-feira, dia 15/11'],
  ['2027-11-21', 'camp', 'Campeonato 42'], ['2027-11-28', 'camp', 'Campeonato 43'],

  ['2027-12-05', 'camp', 'Campeonato 44'],
  [null, 'evento', 'ELEIÇÃO BOLA E LUVA DE OURO', '', 2027, 12],
  ['2027-12-12', 'camp', 'Campeonato 45', 'CONFRATERNIZAÇÃO DA MELHOR TEMPORADA DA HISTÓRIA DO FAROESTE E ENTREGA DOS PRÊMIOS'],
  ['2027-12-19', 'ferias', 'FÉRIAS'], ['2027-12-26', 'ferias', 'FÉRIAS']
];

// Campeonatos de teste (2026), para validar os resultados antes de 2027.
var CALENDARIO_TESTE_2026 = [
  ['2026-11-01', 'camp', 'Campeonato teste 1'], ['2026-11-08', 'camp', 'Campeonato teste 2'],
  ['2026-11-15', 'camp', 'Campeonato teste 3'], ['2026-11-22', 'camp', 'Campeonato teste 4'],
  ['2026-11-29', 'camp', 'Campeonato teste 5']
];

function buildCalendar() {
  return CALENDARIO_TESTE_2026.concat(CALENDARIO_2027).map(function (r) {
    return {
      date: r[0], tipo: r[1], nome: r[2], obs: r[3] || '',
      ano: r[0] ? +r[0].slice(0, 4) : r[4], mes: r[0] ? +r[0].slice(5, 7) : r[5]
    };
  });
}
