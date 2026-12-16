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

  describe('empate por sorteio', () => {
    const sortear = (random: number): TeamsDisplayComponent => {
      const c = criar();
      c.playCount = 1;
      c.drawMode = 'sorteio';
      c.teams = times(['a'], ['b']);
      c.remainingPlayers = ['x'];
      spyOn(Math, 'random').and.returnValue(random);
      c.setDraw();
      return c;
    };

    it('avisa o novo nome quando o Time 2 permanece', () => {
      const c = sortear(0.9);
      expect(c.teams.map(t => t.players)).toEqual([['b'], ['x']]);
      expect(c.ultimoSorteio).toBe('Time 2 (agora Time 1)');
    });

    it('mantém o nome quando o Time 1 permanece', () => {
      const c = sortear(0);
      expect(c.teams.map(t => t.players)).toEqual([['a'], ['x']]);
      expect(c.ultimoSorteio).toBe('Time 1');
    });
  });
});
