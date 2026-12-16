import { Component, OnInit, ViewChild } from '@angular/core';
import { PlayerSelectionComponent } from './components/player-selection/player-selection.component';
import { Team, TeamsDisplayComponent } from './components/teams-display/teams-display.component';
import { StorageService } from './services/storage.service';
import { mesmoNome, nomesRepetidos } from './utils/nomes';

interface Scout {
  player: string;
  pontos: number;
  gols: number;
  assistencias: number;
  jogadasRuins?: number;
  golsContra?: number;
  vitorias?: number;
  defesas?: number;
  frangos?: number;
  actions: { action: string; time: number }[];
}

interface GameState {
  teams: Team[];
  remainingPlayers: string[];
  scouts: Scout[];
  lastActionsByPlayer: { [player: string]: string[] };
  activeTab: 'selection' | 'teams' | 'scouts' | 'config';
  playerCount: number;
  allGoalkeepers: string[];
  gameTimeSecs: number;
  goalLimit: number;
}

const GAME_STATE_KEY = 'gameState';
const SENHA_ADMIN = 'jonas123';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit {
  @ViewChild(PlayerSelectionComponent) playerSelectionComponent!: PlayerSelectionComponent;
  @ViewChild(TeamsDisplayComponent) teamsDisplayComponent!: TeamsDisplayComponent;

  title = 'select-teams-fut';
  activeTab: 'selection' | 'teams' | 'scouts' | 'config' = 'selection';
  teams: Team[] = [];
  remainingTeams: Team[] = [];
  remainingPlayers: string[] = [];
  newPlayerInput: string = '';
  playerCount: number = 5;
  allGoalkeepers: string[] = [];
  scouts: Scout[] = [];
  lastActionsByPlayer: { [player: string]: string[] } = {};
  gameTimeSecs: number = 420;
  goalLimit: number = 2;

  constructor(private storage: StorageService) {}

  async ngOnInit(): Promise<void> {
    const saved = await this.storage.load<GameState>(GAME_STATE_KEY);
    if (saved) {
      this.teams = saved.teams ?? [];
      this.remainingPlayers = saved.remainingPlayers ?? [];
      this.scouts = saved.scouts ?? [];
      this.lastActionsByPlayer = saved.lastActionsByPlayer ?? {};
      this.activeTab = saved.activeTab ?? 'selection';
      this.playerCount = saved.playerCount ?? 0;
      this.allGoalkeepers = saved.allGoalkeepers ?? [];
      this.gameTimeSecs = saved.gameTimeSecs ?? 420;
      this.goalLimit = saved.goalLimit ?? 2;
      this.ensureAllPlayersInScouts();
    }
  }

  private saveGameState(): void {
    const state: GameState = {
      teams: this.teams,
      remainingPlayers: this.remainingPlayers,
      scouts: this.scouts,
      lastActionsByPlayer: this.lastActionsByPlayer,
      activeTab: this.activeTab,
      playerCount: this.playerCount,
      allGoalkeepers: this.allGoalkeepers,
      gameTimeSecs: this.gameTimeSecs,
      goalLimit: this.goalLimit,
    };
    this.storage.save(GAME_STATE_KEY, state);
  }

  saveConfig(): void {
    this.saveGameState();
  }

  resetDbModalAberto = false;
  resetDbSenha = '';
  resetDbErro = false;

  abrirResetDb(): void {
    this.resetDbSenha = '';
    this.resetDbErro = false;
    this.resetDbModalAberto = true;
  }

  async confirmarResetDb(): Promise<void> {
    if (this.resetDbSenha !== SENHA_ADMIN) {
      this.resetDbErro = true;
      return;
    }
    // Antes do clear: para o cronômetro, que grava no banco a cada segundo
    this.teamsDisplayComponent.prepararNovaPartida(420);
    await this.storage.clear();
    this.playerSelectionComponent.reset();
    this.newPlayerInput = '';
    this.teams = [];
    this.remainingPlayers = [];
    this.scouts = [];
    this.lastActionsByPlayer = {};
    this.allGoalkeepers = [];
    this.playerCount = 5;
    this.gameTimeSecs = 420;
    this.goalLimit = 2;
    this.activeTab = 'selection';
    this.resetDbModalAberto = false;
    this.resetDbSenha = '';
  }

  setActiveTab(tab: 'selection' | 'teams' | 'scouts' | 'config'): void {
    this.activeTab = tab;
    this.saveGameState();
  }

  onMatchWinner(ev: { winnerTeam: Team, teams: Team[], remainingPlayers: string[] }): void {
    this.teams = ev.teams;
    this.remainingPlayers = ev.remainingPlayers;
    this.lastActionsByPlayer = {};
    this.scouts.forEach(s => s.actions = []);

    for (const player of ev.winnerTeam.players) {
      let scout = this.scouts.find(s => s.player === player);
      if (!scout) {
        scout = { player, pontos: 0, gols: 0, assistencias: 0, actions: [] };
        this.scouts.push(scout);
      }
      scout.pontos += 1;
      scout.vitorias = (scout.vitorias || 0) + 1;
    }

    this.saveGameState();
  }

  onMatchDraw(ev: { teams: Team[], remainingPlayers: string[] }): void {
    this.teams = ev.teams;
    this.remainingPlayers = ev.remainingPlayers;
    this.lastActionsByPlayer = {};
    this.scouts.forEach(s => s.actions = []);
    this.saveGameState();
  }

  onTeamsUpdated(ev: { teams: Team[], remainingPlayers: string[] }): void {
    this.teams = ev.teams;
    this.remainingPlayers = ev.remainingPlayers;
    this.saveGameState();
  }

  onRemovePlayerAction(ev: { player: string; action: string }): void {
    const { player, action } = ev;

    if (this.lastActionsByPlayer[player]) {
      const index = this.lastActionsByPlayer[player].indexOf(action);
      if (index > -1) {
        this.lastActionsByPlayer[player].splice(index, 1);
      }
    }

    const team = this.teams.find(t => t.players.includes(player) || t.goalkeeper === player);
    const scout = this.scouts.find(s => s.player === player);
    if (scout) {
      const actionIndex = scout.actions.findIndex(a => a.action === action);
      if (actionIndex > -1) {
        scout.actions.splice(actionIndex, 1);
        switch (action) {
          case 'gol':
            scout.gols = Math.max(0, (scout.gols || 0) - 1);
            scout.pontos -= 3;
            if (team) team.goals = Math.max(0, (team.goals || 0) - 1);
            break;
          case 'ruim':
            scout.pontos += 1;
            scout.jogadasRuins = Math.max(0, (scout.jogadasRuins || 0) - 1);
            break;
          case 'contra':
            scout.pontos += 2;
            scout.golsContra = Math.max(0, (scout.golsContra || 0) - 1);
            if (team) {
              const opposingTeam = this.teams.find(t => t !== team);
              if (opposingTeam) opposingTeam.goals = Math.max(0, (opposingTeam.goals || 0) - 1);
            }
            break;
          case 'passe':
            scout.assistencias = Math.max(0, (scout.assistencias || 0) - 1);
            scout.pontos -= 2;
            break;
          case 'defesa':
            scout.defesas = Math.max(0, (scout.defesas || 0) - 1);
            scout.pontos -= 3;
            break;
          case 'frango':
            scout.frangos = Math.max(0, (scout.frangos || 0) - 1);
            scout.pontos += 1;
            break;
        }
      }
    }

    this.saveGameState();
  }

  onGenerateTeams(): void {
    const playerCount = this.playerSelectionComponent.playerCount;
    const players = this.playerSelectionComponent.players;
    const goalkeepers = this.playerSelectionComponent.goalkeepers;
    const headToHeadPlayers = this.playerSelectionComponent.headToHeadPlayers;

    if (playerCount <= 0) {
      alert('Por favor, defina a quantidade de jogadores por time');
      return;
    }

    if (goalkeepers.length < 2) {
      alert('Você precisa de pelo menos 2 goleiros para montar 2 times');
      return;
    }

    const repetidos = nomesRepetidos([...players, ...goalkeepers]);
    if (repetidos.length > 0) {
      alert(`Há nomes repetidos entre jogadores e goleiros: ${repetidos.join(', ')}. Use nomes diferentes, como "João P." e "João M.".`);
      return;
    }

    const numTeams = 2;
    const minPlayers = playerCount * numTeams;
    if (players.length < minPlayers) {
      alert(`Você precisa de pelo menos ${minPlayers} jogadores (sem contar os goleiros) para montar 2 times de ${playerCount}. Há ${players.length} na lista.`);
      return;
    }

    this.playerCount = playerCount;
    this.allGoalkeepers = [...goalkeepers];
    this.lastActionsByPlayer = {};
    this.scouts.forEach(s => s.actions = []);
    this.teamsDisplayComponent.prepararNovaPartida(this.gameTimeSecs);

    const headToHeadArray = Array.from(headToHeadPlayers).filter(p => players.includes(p));
    const regularPlayers = players.filter(p => !headToHeadPlayers.has(p));
    const availableGoalkeepers = [...goalkeepers];

    const shuffledGoalkeepers = this.shuffleArray(availableGoalkeepers);

    const grupos = this.sortearGrupos(headToHeadArray, regularPlayers, playerCount);
    this.teams = grupos.slice(0, numTeams).map((grupo, i) => ({
      name: `Time ${i + 1}`,
      players: grupo,
      goalkeeper: shuffledGoalkeepers[i]
    }));
    // Os demais grupos formam a fila, já na ordem em que vão entrar
    this.remainingPlayers = grupos.slice(numTeams).reduce<string[]>((fila, g) => [...fila, ...g], []);

    this.ensureAllPlayersInScouts();
    this.activeTab = 'teams';
    this.saveGameState();
  }

  // Sorteia todos os jogadores em grupos de `porTime` (o último pode ficar
  // incompleto), dividindo os cabeças de chave por igual entre os grupos.
  private sortearGrupos(cabecas: string[], demais: string[], porTime: number): string[][] {
    const total = cabecas.length + demais.length;
    const vagas = Array.from(
      { length: Math.ceil(total / porTime) },
      (_, i) => Math.min(porTime, total - i * porTime)
    );
    const grupos: string[][] = vagas.map(() => []);

    for (const cabeca of this.shuffleArray(cabecas)) {
      // Grupo com menos cabeças até aqui; no empate, o que joga primeiro
      const destino = grupos
        .filter((g, i) => g.length < vagas[i])
        .reduce((menor, g) => g.length < menor.length ? g : menor);
      destino.push(cabeca);
    }

    const fila = this.shuffleArray(demais);
    grupos.forEach((g, i) => g.push(...fila.splice(0, vagas[i] - g.length)));
    return grupos;
  }

  private calculateRemainingPlayers(): void {
    const usedPlayers = new Set<string>();
    for (const team of this.teams) {
      for (const player of team.players) usedPlayers.add(player);
    }
    const allPlayers = [...this.playerSelectionComponent.players];
    this.remainingPlayers = allPlayers.filter(p => !usedPlayers.has(p));
  }

  private ensureAllPlayersInScouts(): void {
    const allPlayers = new Set<string>();
    for (const team of this.teams) {
      for (const p of team.players) allPlayers.add(p);
      allPlayers.add(team.goalkeeper);
    }
    for (const p of this.remainingPlayers) allPlayers.add(p);

    for (const player of allPlayers) {
      if (!this.scouts.find(s => s.player === player)) {
        this.scouts.push({ player, pontos: 0, gols: 0, assistencias: 0, actions: [] });
      }
    }
  }

  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  getHeadToHeadPlayers(): Set<string> {
    return this.playerSelectionComponent?.headToHeadPlayers || new Set();
  }

  onPlayerAction(ev: { player: string; action: string }): void {
    const { player, action } = ev;
    let scout = this.scouts.find(s => s.player === player);
    const now = Date.now();
    if (!scout) {
      scout = { player, pontos: 0, gols: 0, assistencias: 0, actions: [] };
      this.scouts.push(scout);
    }

    scout.actions.push({ action, time: now });

    if (!this.lastActionsByPlayer[player]) this.lastActionsByPlayer[player] = [];
    this.lastActionsByPlayer[player].push(action);

    switch (action) {
      case 'gol':
        scout.gols = (scout.gols || 0) + 1;
        scout.pontos += 3;
        break;
      case 'ruim':
        scout.pontos -= 1;
        scout.jogadasRuins = (scout.jogadasRuins || 0) + 1;
        break;
      case 'contra':
        scout.pontos -= 2;
        scout.golsContra = (scout.golsContra || 0) + 1;
        break;
      case 'passe':
        scout.assistencias = (scout.assistencias || 0) + 1;
        scout.pontos += 2;
        break;
      case 'defesa':
        scout.defesas = (scout.defesas || 0) + 1;
        scout.pontos += 3;
        break;
      case 'frango':
        scout.frangos = (scout.frangos || 0) + 1;
        scout.pontos -= 1;
        break;
    }

    this.saveGameState();
  }

  getEmptySet(): Set<string> {
    return new Set();
  }

  Math = Math;

  addNewPlayer(): void {
    const digitado = this.newPlayerInput.trim();
    if (!digitado) return;

    const naPartida = this.teams.reduce<string[]>(
      (nomes, t) => [...nomes, ...t.players, t.goalkeeper], [...this.remainingPlayers]);
    if (naPartida.some(p => mesmoNome(p, digitado))) {
      alert(`Já existe "${digitado}" na partida. Use um nome diferente, como "${digitado} 2".`);
      return;
    }

    // Quem já é conhecido volta com a mesma grafia, para manter os pontos do ranking
    const conhecidos = [
      ...this.playerSelectionComponent.players,
      ...this.playerSelectionComponent.goalkeepers,
      ...this.scouts.map(s => s.player)
    ];
    const playerName = conhecidos.find(p => mesmoNome(p, digitado)) ?? digitado;

    this.remainingPlayers.push(playerName);
    // Entra também na seleção, para não sumir ao gerar os times de novo
    this.playerSelectionComponent.addPlayer(playerName);
    this.newPlayerInput = '';
    this.ensureAllPlayersInScouts();
    this.saveGameState();
  }

  removeNewPlayer(index: number): void {
    if (this.remainingPlayers.hasOwnProperty(index)) {
      const [player] = this.remainingPlayers.splice(index, 1);
      const aindaParticipa = this.remainingPlayers.includes(player)
        || this.teams.some(t => t.players.includes(player) || t.goalkeeper === player);
      if (!aindaParticipa) this.playerSelectionComponent.removePlayer(player);
      this.saveGameState();
    }
  }

  moveRemainingUp(index: number): void {
    if (index <= 0 || index >= this.remainingPlayers.length) return;
    const arr = this.remainingPlayers;
    [arr[index - 1], arr[index]] = [arr[index], arr[index - 1]];
    this.saveGameState();
  }

  moveRemainingDown(index: number): void {
    if (index < 0 || index >= this.remainingPlayers.length - 1) return;
    const arr = this.remainingPlayers;
    [arr[index], arr[index + 1]] = [arr[index + 1], arr[index]];
    this.saveGameState();
  }

  applyNewPlayers(): void {
    const playerCount = this.playerSelectionComponent.playerCount;
    const allPlayers = [...this.playerSelectionComponent.players];
    const allGoalkeepers = this.playerSelectionComponent.goalkeepers;

    if (allGoalkeepers.length < 2) {
      alert('Você precisa de pelo menos 2 goleiros para montar 2 times');
      return;
    }

    const numTeams = 2;
    const shuffledAllPlayers = this.shuffleArray(allPlayers);
    const shuffledGoalkeepers = this.shuffleArray(allGoalkeepers);

    this.teams = [];
    for (let i = 0; i < numTeams; i++) {
      this.teams.push({ name: `Time ${i + 1}`, players: [], goalkeeper: shuffledGoalkeepers[i] });
    }

    let currentTeamIndex = 0;
    for (const player of shuffledAllPlayers) {
      if (this.teams[currentTeamIndex].players.length < playerCount) {
        this.teams[currentTeamIndex].players.push(player);
      }
      if (this.teams[currentTeamIndex].players.length === playerCount) {
        currentTeamIndex++;
        if (currentTeamIndex >= this.teams.length) currentTeamIndex = 0;
      }
    }

    this.calculateRemainingPlayers();
    this.newPlayerInput = '';
    this.saveGameState();
  }
}
