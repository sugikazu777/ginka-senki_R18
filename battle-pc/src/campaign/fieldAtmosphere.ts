import type { BattleState, Unit } from '../engine/types';
import type { Pos } from '../engine/battle/api';
import { inDanger } from './battlePolish';
import type { FieldSound } from './fieldSound';

export type Atmosphere = {
  scene: 'calm' | 'close' | 'melee' | 'boss' | 'victory' | 'defeat';
  danger: boolean;
  lastWatch: boolean;
};

type Visible = Pick<Unit, 'uid'|'team'|'boss'|'x'|'y'|'hp'|'maxhp'>;

// apply() has already resolved the entire enemy phase. Only consume positions
// and HP as they appear on screen, never a later casualty or reinforcement.
export class FieldAtmosphere {
  private visible = new Map<string,Visible>();
  private duel?: string;
  private lastWatch = false;
  private result?: string;
  private previous?: Atmosphere;

  constructor(private board: HTMLElement, private sound: FieldSound) {}

  sync(s: BattleState) {
    this.visible.clear();
    for (const {uid,team,boss,x,y,hp,maxhp,alive} of s.units) {
      if (alive && team!=='neutral') this.visible.set(uid,{uid,team,boss,x,y,hp,maxhp});
    }
    this.result = s.result;
    this.lastWatch = s.turn===s.stage.turns;
    this.refresh();
  }

  reset() {
    this.duel = undefined;
    this.previous = undefined;
    this.sound.reset();
  }

  move(uid:string, to:Pos) {
    const unit = this.visible.get(uid);
    if (!unit) return;
    unit.x = to.x;
    unit.y = to.y;
    this.refresh();
  }

  engage(attacker:Unit, target:Unit) {
    const enemy = attacker.team==='enemy' ? attacker : target;
    this.duel = enemy.boss ? enemy.uid : undefined;
    this.refresh(true);
  }

  health(uid:string, hp:number, maxhp:number, victory=false) {
    const unit = this.visible.get(uid);
    if (unit) {
      unit.hp = hp;
      unit.maxhp = maxhp;
    }
    if (victory) this.result = 'win';
    this.refresh(true);
  }

  finish(won:boolean) {
    this.result = won ? 'win' : 'lose';
    this.refresh();
  }

  private refresh(inStrike=false) {
    const units = [...this.visible.values()].filter(u=>u.hp>0);
    const allies = units.filter(u=>u.team==='player');
    const enemies = units.filter(u=>u.team==='enemy' && allies.some(a=>Math.abs(a.x-u.x)+Math.abs(a.y-u.y)<=3));
    // A ranged strike can reach beyond the three-cell proximity check.
    if (!(inStrike ? units : enemies).some(e=>e.uid===this.duel)) this.duel = undefined;
    const scene = this.result ? this.result==='win' ? 'victory' : 'defeat'
      : this.duel ? 'boss' : enemies.length>=2 ? 'melee' : enemies.length ? 'close' : 'calm';
    const danger = !this.result && allies.some(u=>inDanger(u.hp,u.maxhp));
    const lastWatch = !this.result && this.lastWatch;
    const old = this.previous;
    if (old && old.scene===scene && old.danger===danger && old.lastWatch===lastWatch) return;
    this.board.dataset.air = scene;
    this.board.toggleAttribute('data-peril',danger);
    this.previous = {scene,danger,lastWatch};
    this.sound.update(this.previous);
  }
}
