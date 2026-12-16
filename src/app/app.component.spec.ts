import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { AppComponent } from './app.component';
import { PlayerSelectionComponent } from './components/player-selection/player-selection.component';
import { ScoutsDisplayComponent } from './components/scouts-display/scouts-display.component';
import { TeamsDisplayComponent } from './components/teams-display/teams-display.component';
import { StorageService } from './services/storage.service';

describe('AppComponent', () => {
  let fixture: ComponentFixture<AppComponent>;
  let app: AppComponent;
  let selection: PlayerSelectionComponent;
  let display: TeamsDisplayComponent;
  let storage: StorageService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [
        AppComponent,
        PlayerSelectionComponent,
        TeamsDisplayComponent,
        ScoutsDisplayComponent
      ],
    }).compileComponents();

    storage = TestBed.inject(StorageService);
    await storage.clear();

    fixture = TestBed.createComponent(AppComponent);
    app = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    // Espera as leituras iniciais do IndexedDB feitas pelos componentes
    await storage.load('qualquer');

    selection = app.playerSelectionComponent;
    display = app.teamsDisplayComponent;
    selection.playerCount = 2;
    selection.playersText = 'a\nb\nc\nd';
    selection.updatePlayersFromTextarea();
    selection.goalkeepersText = 'G1\nG2';
    selection.updateGoalkeepersFromTextarea();
  });

  afterEach(() => fixture.destroy());

  const emCampo = () => app.teams.reduce<string[]>((acc, t) => acc.concat(t.players), []);

  it('mostra o título', () => {
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Seletor de Times Fut');
  });

  describe('gerar times', () => {
    const preparar = (porTime: number, jogadores: string, cabecas = '') => {
      selection.playerCount = porTime;
      selection.players = jogadores.split('');
      selection.headToHeadPlayers = new Set(cabecas.split('').filter(p => p));
    };
    const tamanhos = () => app.teams.map(t => t.players.length);

    it('bloqueia com menos de 2 times completos e preserva a partida atual', () => {
      const alerta = spyOn(window, 'alert');
      app.onGenerateTeams();
      const times = app.teams;

      preparar(5, 'abcdefghi');
      app.onGenerateTeams();

      expect(alerta.calls.mostRecent().args[0]).toContain('pelo menos 10 jogadores');
      expect(app.teams).toBe(times);
      expect(app.playerCount).toBe(2);
    });

    it('libera com exatamente 2 times completos', () => {
      const alerta = spyOn(window, 'alert');
      preparar(5, 'abcdefghij');
      app.onGenerateTeams();
      expect(alerta).not.toHaveBeenCalled();
      expect(tamanhos()).toEqual([5, 5]);
      expect(app.remainingPlayers).toEqual([]);
    });

    it('completa os dois times com qualquer quantidade de cabeças de chave', () => {
      const todos = 'abcdefghijkl';
      for (let n = 0; n <= todos.length; n++) {
        preparar(5, todos, todos.slice(0, n));
        app.onGenerateTeams();
        expect(tamanhos()).toEqual([5, 5]);
        expect([...emCampo(), ...app.remainingPlayers].sort().join('')).toBe(todos);
      }
      preparar(5, 'abcdefghij', 'abcdefghi');
      app.onGenerateTeams();
      expect(tamanhos()).toEqual([5, 5]);
    });
  });

  describe('cabeças de chave', () => {
    // Quantos cabeças de chave há em cada time, seguindo pela fila do banco
    const cabecasPorTime = (total: number, cabecas: number): number[] => {
      const todos = Array.from({ length: total }, (_, i) => `j${i}`);
      selection.playerCount = 5;
      selection.players = todos;
      selection.headToHeadPlayers = new Set(todos.slice(0, cabecas));
      app.onGenerateTeams();

      const grupos = app.teams.map(t => t.players);
      for (let i = 0; i < app.remainingPlayers.length; i += 5) {
        grupos.push(app.remainingPlayers.slice(i, i + 5));
      }
      expect(([] as string[]).concat(...grupos).sort()).toEqual([...todos].sort());
      return grupos.map(g => g.filter(p => selection.headToHeadPlayers.has(p)).length);
    };

    it('divide entre todos os times, incluindo os do banco', () => {
      expect(cabecasPorTime(15, 3)).toEqual([1, 1, 1]);
      expect(cabecasPorTime(20, 8)).toEqual([2, 2, 2, 2]);
      expect(cabecasPorTime(15, 4)).toEqual([2, 1, 1]);
    });

    it('com menos cabeças que times, quem joga primeiro recebe', () => {
      expect(cabecasPorTime(15, 2)).toEqual([1, 1, 0]);
    });

    it('respeita as vagas do último time incompleto', () => {
      expect(cabecasPorTime(13, 3)).toEqual([1, 1, 1]);
      expect(cabecasPorTime(11, 8)).toEqual([4, 3, 1]);
      expect(cabecasPorTime(13, 13)).toEqual([5, 5, 3]);
    });

    it('a lista para marcar acompanha a digitação, mesmo com times já gerados', () => {
      app.onGenerateTeams();
      const times = app.teams;
      selection.toggleHeadToHead('a');

      const campo = fixture.nativeElement.querySelector('#players');
      campo.value = 'a\nb\nc\nd\nnovo';
      campo.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      const opcoes: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.player-checkbox'));
      expect(opcoes.map(o => o.textContent?.trim())).toEqual(['a', 'b', 'c', 'd', 'novo']);
      expect(selection.isHeadToHead('a')).toBeTrue();
      expect(app.teams).toBe(times);
    });

    it('mostra a estrela na fila', () => {
      cabecasPorTime(15, 3);
      fixture.detectChanges();
      const fila = fixture.nativeElement.querySelector('.remaining-players-table');
      expect(fila.textContent.split('⭐').length - 1).toBe(1);
    });
  });

  describe('contador da seleção', () => {
    const contar = (porTime: number, n: number) => {
      selection.playerCount = porTime;
      selection.playersText = Array.from({ length: n }, (_, i) => `j${i}`).join('\n\n');
      return selection.contagemJogadores;
    };

    it('mostra quantos faltam, ignorando linhas vazias', () => {
      expect(contar(5, 8)).toEqual(jasmine.objectContaining({
        total: 8, minimo: 10, completo: false, porcentagem: 80, texto: 'Faltam 2 para gerar os times'
      }));
      expect(contar(5, 9).texto).toBe('Falta 1 para gerar os times');
    });

    it('mostra os times completos e quem sobra', () => {
      expect(contar(5, 10).texto).toBe('2 times de 5 completos');
      expect(contar(5, 16).texto).toBe('3 times de 5 completos + 1 jogador');
      expect(contar(5, 16).porcentagem).toBe(100);
    });

    it('avisa nome repetido e não conta duas vezes', () => {
      contar(2, 0);
      selection.playersText = 'a\nb\nmiguel\nMiguel ';
      expect(selection.contagemJogadores).toEqual(jasmine.objectContaining({
        total: 3, completo: false, repetido: true, texto: 'Nome repetido: miguel'
      }));
      expect(selection.contagemGoleiros.repetido).toBeFalse();

      selection.playersText = 'a\nb\nmiguel\nmiguel2';
      expect(selection.contagemJogadores.completo).toBeTrue();
    });

    it('avisa nas duas listas quando o goleiro também está nos jogadores', () => {
      selection.playersText = 'a\nb\nc\ng1';
      expect(selection.contagemJogadores.texto).toBe('Nome repetido: g1');
      expect(selection.contagemGoleiros.repetido).toBeTrue();
    });

    it('não quebra sem a quantidade por time', () => {
      expect(contar(null as any, 3)).toEqual(jasmine.objectContaining({ total: 3, completo: false, porcentagem: 0 }));
    });

    it('atualiza na tela enquanto digita', () => {
      const campo = fixture.nativeElement.querySelector('#players');
      campo.value = 'a\nb\nc';
      campo.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.contador-total').textContent).toBe('3');
    });
  });

  describe('nomes repetidos', () => {
    let alerta: jasmine.Spy;
    beforeEach(() => alerta = spyOn(window, 'alert'));

    const adicionar = (nome: string) => {
      app.newPlayerInput = nome;
      app.addNewPlayer();
    };

    it('não gera os times com jogadores repetidos, mesmo mudando maiúsculas e espaços', () => {
      selection.players = ['João  P', 'b', 'c', 'joão p', 'd'];
      app.onGenerateTeams();
      expect(alerta.calls.mostRecent().args[0]).toContain('goleiros: João  P.');
      expect(app.teams).toEqual([]);
    });

    it('não gera os times com o mesmo nome em jogadores e goleiros', () => {
      selection.players = ['a', 'b', 'c', 'g1'];
      app.onGenerateTeams();
      expect(alerta).toHaveBeenCalledTimes(1);
      expect(app.teams).toEqual([]);
    });

    it('não adiciona quem já está em campo, no gol ou no banco', () => {
      app.onGenerateTeams();
      adicionar('novo');
      for (const nome of ['A', 'g1', ' NOVO ']) {
        adicionar(nome);
      }
      expect(alerta).toHaveBeenCalledTimes(3);
      expect(app.remainingPlayers).toEqual(['novo']);
      expect(app.newPlayerInput).toBe(' NOVO ');
    });

    it('quem saiu pode voltar e mantém os pontos', () => {
      app.onGenerateTeams();
      adicionar('Novo');
      app.onPlayerAction({ player: 'Novo', action: 'gol' });
      app.removeNewPlayer(0);
      adicionar('novo');
      expect(alerta).not.toHaveBeenCalled();
      expect(app.remainingPlayers).toEqual(['Novo']);
      expect(app.scouts.filter(s => s.player.toLowerCase() === 'novo').map(s => s.pontos)).toEqual([3]);
    });
  });

  describe('gerar times de novo', () => {
    it('mantém quem foi adicionado pela aba Times', () => {
      app.onGenerateTeams();
      app.newPlayerInput = 'novo';
      app.addNewPlayer();

      app.onGenerateTeams();

      expect([...emCampo(), ...app.remainingPlayers].sort()).toEqual(['a', 'b', 'c', 'd', 'novo']);
      expect(selection.playersText).toBe('a\nb\nc\nd\nnovo');
    });

    it('não traz de volta quem foi removido do banco', () => {
      app.onGenerateTeams();
      app.newPlayerInput = 'novo';
      app.addNewPlayer();
      app.removeNewPlayer(0);

      app.onGenerateTeams();

      expect([...emCampo(), ...app.remainingPlayers].sort()).toEqual(['a', 'b', 'c', 'd']);
    });

    it('limpa as ações e o cronômetro da partida anterior, mas mantém os pontos', () => {
      app.gameTimeSecs = 300;
      app.onGenerateTeams();
      app.onPlayerAction({ player: 'a', action: 'gol' });
      display.timeRemaining = 0;
      display.timeUp = true;

      app.onGenerateTeams();

      const scout = app.scouts.find(s => s.player === 'a');
      expect(app.lastActionsByPlayer).toEqual({});
      expect(scout?.actions).toEqual([]);
      expect(scout?.pontos).toBe(3);
      expect(display.timeRemaining).toBe(300);
      expect(display.timeUp).toBeFalse();
    });
  });

  it('resetar o banco limpa a seleção, o cronômetro e o que está gravado', async () => {
    app.gameTimeSecs = 300;
    app.onGenerateTeams();
    fixture.detectChanges();
    display.startTimer();
    app.resetDbSenha = 'jonas123';

    await app.confirmarResetDb();
    fixture.detectChanges();

    expect(selection.players).toEqual([]);
    expect(selection.playersText).toBe('');
    expect(selection.goalkeepers).toEqual([]);
    expect(app.teams).toEqual([]);
    expect(display.isRunning).toBeFalse();
    expect(display.timeRemaining).toBe(420);
    expect(await storage.load('gameState')).toBeNull();
    expect(await storage.load('playerSelectionState')).toBeNull();
    expect(await storage.load('timerState')).toBeNull();
  });
});
