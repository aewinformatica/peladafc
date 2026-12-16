import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { StorageService } from '../../services/storage.service';
import { mesmoNome, nomesRepetidos, nomesUnicos } from '../../utils/nomes';

interface PlayerSelectionState {
  playerCount: number;
  players: string[];
  goalkeepers: string[];
  headToHeadPlayers: string[];
  playersText: string;
  goalkeepersText: string;
}

export interface Contagem {
  total: number;
  minimo: number;
  completo: boolean;
  repetido: boolean;
  porcentagem: number;
  texto: string;
}

const lerNomes = (texto: string): string[] =>
  texto.split('\n').map(n => n.trim()).filter(n => n.length > 0);

const plural = (n: number, singular: string, varios: string): string =>
  `${n} ${n === 1 ? singular : varios}`;

const SELECTION_KEY = 'playerSelectionState';

@Component({
  selector: 'app-player-selection',
  templateUrl: './player-selection.component.html',
  styleUrls: ['./player-selection.component.css']
})
export class PlayerSelectionComponent implements OnInit {
  @Output() generateTeams = new EventEmitter<void>();

  playerCount: number = 5;
  players: string[] = [];
  goalkeepers: string[] = [];
  headToHeadPlayers: Set<string> = new Set();
  playersText: string = '';
  goalkeepersText: string = '';

  constructor(private storage: StorageService) {}

  async ngOnInit(): Promise<void> {
    const saved = await this.storage.load<PlayerSelectionState>(SELECTION_KEY);
    if (saved) {
      this.playerCount = saved.playerCount ?? 5;
      this.players = saved.players ?? [];
      this.goalkeepers = saved.goalkeepers ?? [];
      this.headToHeadPlayers = new Set(saved.headToHeadPlayers ?? []);
      this.playersText = saved.playersText ?? '';
      this.goalkeepersText = saved.goalkeepersText ?? '';
    }
  }

  private saveState(): void {
    const state: PlayerSelectionState = {
      playerCount: this.playerCount,
      players: this.players,
      goalkeepers: this.goalkeepers,
      headToHeadPlayers: Array.from(this.headToHeadPlayers),
      playersText: this.playersText,
      goalkeepersText: this.goalkeepersText,
    };
    this.storage.save(SELECTION_KEY, state);
  }

  // As contagens usam o texto digitado, para atualizar a cada tecla
  get contagemJogadores(): Contagem {
    const nomes = lerNomes(this.playersText);
    const total = nomesUnicos(nomes).length;
    const porTime = this.playerCount > 0 ? this.playerCount : 0;
    if (!porTime) return this.contar(nomes, 0, 'Defina a quantidade por time');

    const times = Math.floor(total / porTime);
    const sobra = total % porTime;
    return this.contar(
      nomes,
      porTime * 2,
      `${times} times de ${porTime} completos` + (sobra ? ` + ${plural(sobra, 'jogador', 'jogadores')}` : '')
    );
  }

  get contagemGoleiros(): Contagem {
    return this.contar(lerNomes(this.goalkeepersText), 2, 'Goleiros completos');
  }

  private contar(nomes: string[], minimo: number, textoCompleto: string): Contagem {
    // Nome repetido não conta duas vezes; vale também entre jogadores e goleiros
    const total = nomesUnicos(nomes).length;
    const falta = minimo - total;
    const repetidos = nomesRepetidos([...lerNomes(this.playersText), ...lerNomes(this.goalkeepersText)])
      .filter(r => nomes.some(n => mesmoNome(n, r)));
    const textoFalta = `${falta === 1 ? 'Falta' : 'Faltam'} ${falta} para gerar os times`;
    const textoRepetido = `${repetidos.length === 1 ? 'Nome repetido' : 'Nomes repetidos'}: ${repetidos.join(', ')}`;

    return {
      total,
      minimo,
      completo: minimo > 0 && falta <= 0 && !repetidos.length,
      repetido: repetidos.length > 0,
      porcentagem: minimo > 0 ? Math.min(100, total / minimo * 100) : 0,
      texto: repetidos.length ? textoRepetido : falta > 0 ? textoFalta : textoCompleto
    };
  }

  updatePlayersFromTextarea(): void {
    this.players = lerNomes(this.playersText);
    this.saveState();
  }

  updateGoalkeepersFromTextarea(): void {
    this.goalkeepers = lerNomes(this.goalkeepersText);
    this.saveState();
  }

  addPlayer(player: string): void {
    if ([...this.players, ...this.goalkeepers].includes(player)) return;
    this.setPlayers([...this.players, player]);
  }

  removePlayer(player: string): void {
    if (!this.players.includes(player)) return;
    this.headToHeadPlayers.delete(player);
    this.setPlayers(this.players.filter(p => p !== player));
  }

  private setPlayers(players: string[]): void {
    this.players = players;
    this.playersText = players.join('\n');
    this.saveState();
  }

  // Só limpa a memória; quem chama é responsável por limpar o banco
  reset(): void {
    this.playerCount = 5;
    this.players = [];
    this.goalkeepers = [];
    this.headToHeadPlayers = new Set();
    this.playersText = '';
    this.goalkeepersText = '';
  }

  toggleHeadToHead(player: string): void {
    if (this.headToHeadPlayers.has(player)) {
      this.headToHeadPlayers.delete(player);
    } else {
      this.headToHeadPlayers.add(player);
    }
    this.saveState();
  }

  isHeadToHead(player: string): boolean {
    return this.headToHeadPlayers.has(player);
  }

  onPlayerCountChange(): void {
    this.saveState();
  }

  onGenerateTeams(): void {
    this.saveState();
    this.generateTeams.emit();
  }
}
