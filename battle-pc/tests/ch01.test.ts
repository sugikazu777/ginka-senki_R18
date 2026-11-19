import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import story from '../src/adv/scenario.json';
const source=readFileSync(new URL('../../docs/ch01-source/ginka_ch01_adv_scenario_draft2.md',import.meta.url),'utf8');
const byId=new Map(story.nodes.map(n=>[n.id,n]));
test('Chapter 1 retains every nonempty source line and every exact dialogue',()=>{
 const lines=source.split(/\r?\n/);assert.equal(createHash('sha256').update(source).digest('hex'),story.sha256);
 for(const [i,line] of lines.entries())if(line.trim()){const nodes=story.nodes.filter(n=>n.sourceLine===i+1);assert.equal(nodes.length,1);assert.equal(nodes[0].raw,line)}
 const dialogue=lines.map(l=>l.trim()).filter(l=>l.startsWith('「')&&l.endsWith('」')).map(l=>l.slice(1,-1));
 assert.deepEqual(story.nodes.filter(n=>n.kind==='dialogue').map(n=>n.text),dialogue);assert.equal(dialogue.length,61);
});
test('Both optional routes reach battle without accidentally playing arrival events',()=>{
 for(const branch of [0,1]){let id:string|null=story.entries.scene1;const seen=new Set<string>();while(id&&id!=='battle'){assert.ok(!seen.has(id));seen.add(id);const n:typeof story.nodes[number]=byId.get(id)!;assert.ok(n);assert.ok(!n.scene?.startsWith('round'));id=n.kind==='choice'?n.choice![branch].next:n.next}assert.equal(id,'battle');assert.equal(seen.has(story.entries.optional),branch===1)}
 for(const section of ['round2','round3'] as const){let id:string|null=story.entries[section];let count=0;while(id){const n:typeof story.nodes[number]=byId.get(id)!;assert.equal(n.scene,section);if(n.kind==='dialogue')count++;id=n.next}assert.equal(count,section==='round2'?3:4)}
});
test('Music cues and controversial source wording are preserved',()=>{
 const scene2=story.nodes.filter(n=>n.scene==='scene2');assert.equal(scene2.find(n=>n.kind==='narration')?.bgm,'town');assert.equal(scene2.find(n=>n.kind==='dialogue')?.bgm,'urgent');
 assert.ok(story.nodes.some(n=>n.scene==='round2'&&n.text.includes('森の奥からの増援は今のところなさそうです')));
 assert.ok(story.nodes.some(n=>n.se==='draw-sword'&&n.bgm==='battle'));
});
