import { StorageService } from '../../services/storage.service';
import { Team, TeamsDisplayComponent } from './teams-display.component';

describe('TeamsDisplayComponent', () => {
  const criar = (timerSalvo: { timeRemaining: number } | null = null): TeamsDisplayComponent => {
    const storage = {
      load: async () => timerSalvo,
      save: async () => {},
    } as unknown as StorageService;
    return new TeamsDisplayComponent(storage);
  };

  const times = (a: string[], b: string[]): Team[] => [
    { name: 'Time 1', players: a, goalkeeper: 'G1', goals: 0 },
    { name: 'Time 2', players: b, goalkeeper: 'G2', goals: 0 },
  ];

  it('ao recarregar com o tempo zerado, continua aguardando o resultado', async () => {
    const c = criar({ timeRemaining: 0 });
    c.teams = times(['a'], ['b']);
    await c.ngOnInit();
    expect(c.aguardandoResultado).toBeTrue();
  });

  it('ao recarregar no meio da partida, permite continuar', async () => {
    const c = criar({ timeRemaining: 100 });
    c.teams = times(['a'], ['b']);
    await c.ngOnInit();
    expect(c.aguardandoResultado).toBeFalse();
    expect(c.timeRemaining).toBe(100);
  });

  it('se faltar gente, o novo time entra incompleto com o goleiro', () => {
    const c = criar();
    c.playCount = 3;
    c.teams = times(['a', 'b', 'c'], ['d', 'e']);
    c.setWinner(c.teams[0]);
    expect(c.teams.length).toBe(2);
    expect(c.teams[1].players).toEqual(['d', 'e']);
    expect(c.teams[1].goalkeeper).toBe('G2');
    expect(c.remainingPlayers).toEqual([]);
  });

  describe('empate', () => {
    const jogadores = (c: TeamsDisplayComponent) => c.teams.map(t => t.players);

    const criarPartida = (banco: string[]): TeamsDisplayComponent => {
      const c = criar();
      c.playCount = 2;
      c.teams = times(['a', 'b'], ['c', 'd']);
      c.remainingPlayers = banco;
      return c;
    };

    it('sem vitória anterior, sorteia quem fica (Time 1)', () => {
      const c = criarPartida(['x', 'y']);
      spyOn(Math, 'random').and.returnValue(0);
      expect(c.tipoEmpate).toBe('sorteio');
      c.setDraw();
      expect(jogadores(c)).toEqual([['a', 'b'], ['x', 'y']]);
      expect(c.remainingPlayers).toEqual(['c', 'd']);
      expect(c.resultadoEmpate).toEqual(['🎲 Sorteado: Time 1 continua em campo.']);
    });

    it('sem vitória anterior, sorteia quem fica (Time 2) e avisa o novo nome', () => {
      const c = criarPartida(['x', 'y']);
      spyOn(Math, 'random').and.returnValue(0.9);
      c.setDraw();
      expect(jogadores(c)).toEqual([['c', 'd'], ['x', 'y']]);
      expect(c.resultadoEmpate).toEqual(['🎲 Sorteado: Time 2 (agora Time 1) continua em campo.']);
    });

    it('ficar por sorteio não dá vantagem no empate seguinte', () => {
      const c = criarPartida(['x', 'y']);
      c.setDraw();
      expect(c.tipoEmpate).toBe('sorteio');
    });

    it('quem vem de vitória fica, e mantém a vantagem nos empates seguintes', () => {
      const c = criarPartida(['x', 'y']);
      c.setWinner(c.teams[1]);
      spyOn(Math, 'random').and.returnValue(0.9);

      expect(c.tipoEmpate).toBe('vantagem');
      c.setDraw();
      expect(jogadores(c)).toEqual([['c', 'd'], ['a', 'b']]);
      c.setDraw();
      expect(jogadores(c)).toEqual([['c', 'd'], ['x', 'y']]);
    });

    it('a vantagem passa para quem vencer o time que vinha ganhando', () => {
      const c = criarPartida(['x', 'y']);
      c.setWinner(c.teams[0]);
      c.setWinner(c.teams[1]);
      expect(c.timeComVantagem?.players).toEqual(['x', 'y']);
      expect(c.teams.filter(t => t.vantagem).length).toBe(1);
    });

    it('com 2 times na próxima, os dois saem mesmo com vantagem e a ordem é sorteada', () => {
      const c = criarPartida(['x', 'y', 'z', 'w', 'r']);
      c.teams[0].vantagem = true;
      spyOn(Math, 'random').and.returnValue(0.9);
      expect(c.tipoEmpate).toBe('doisSaem');
      c.setDraw();
      expect(jogadores(c)).toEqual([['x', 'y'], ['z', 'w']]);
      expect(c.teams.map(t => t.goalkeeper)).toEqual(['G1', 'G2']);
      expect(c.remainingPlayers).toEqual(['r', 'c', 'd', 'a', 'b']);
      expect(c.resultadoEmpate.slice(1)).toEqual(['1º Time 2: c, d', '2º Time 1: a, b']);
      expect(c.timeComVantagem).toBeUndefined();
    });

    it('segundo time incompleto na próxima não conta como 2 times', () => {
      expect(criarPartida(['x', 'y', 'z']).tipoEmpate).toBe('sorteio');
    });
  });
});
