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
