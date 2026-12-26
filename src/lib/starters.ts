import type { Clip } from './types'

type Starter = Pick<Clip, 'name' | 'triggers'> & { synth: string; pinned?: boolean }

const STARTERS: Starter[] = [
  { synth: 'rimshot', name: 'Rimshot', pinned: true, triggers: ['get it', 'joke', 'pun', 'walks into a bar', 'said no one', 'thats what she said', 'mother in law'] },
  { synth: 'crickets', name: 'Crickets', pinned: true, triggers: ['anyway', 'anyways', 'tough crowd', 'nobody laughed', 'is this thing on', 'awkward', 'nothing'] },
  { synth: 'airhorn', name: 'Airhorn', pinned: true, triggers: ['lets go', 'lets gooo', 'huge', 'legend', 'won', 'champion', 'make some noise', 'number one'] },
  { synth: 'sadTrombone', name: 'Sad trombone', pinned: true, triggers: ['wife left', 'girlfriend left', 'left me', 'divorce', 'got fired', 'lost my job', 'broke up', 'dumped', 'failed', 'single', 'lonely', 'live with my mom', 'didnt work out'] },
  { synth: 'applause', name: 'Applause', pinned: true, triggers: ['thank you', 'give it up for', 'graduated', 'sober', 'years clean', 'got married', 'proud', 'birthday', 'congratulations'] },
  { synth: 'buzzer', name: 'Wrong buzzer', pinned: true, triggers: ['wrong', 'incorrect', 'thats not true', 'i guess', 'no way', 'lied', 'liar', 'flat earth'] },
  { synth: 'ding', name: 'Correct ding', triggers: ['correct', 'exactly', 'thats right', 'good point', 'genius', 'idea'] },
  { synth: 'fart', name: 'Fart', triggers: ['stomach', 'taco bell', 'bathroom', 'toilet', 'sit down', 'smell', 'beans', 'gas', 'bent over', 'excuse me'] },
  { synth: 'drumroll', name: 'Drum roll', triggers: ['and the winner is', 'guess what', 'you ready', 'the big reveal', 'announce', 'wait for it', 'drum roll'] },
  { synth: 'boing', name: 'Boing', triggers: ['excited', 'sexy', 'hot', 'naked', 'viagra', 'bounce', 'trampoline', 'jumped'] },
  { synth: 'dunDunDun', name: 'Dun dun dunnn', triggers: ['secret', 'pregnant', 'cheating', 'cheated', 'murder', 'killed', 'found out', 'the truth is', 'behind me', 'my father', 'twist'] },
  { synth: 'chaChing', name: 'Cha-ching', triggers: ['money', 'paid', 'dollars', 'rich', 'million', 'sold', 'salary', 'sponsor', 'bitcoin', 'expensive', 'onlyfans'] },
  { synth: 'slideWhistle', name: 'Slide whistle', triggers: ['fell', 'fall', 'dropped', 'went down', 'crashed', 'stairs', 'small', 'tiny', 'shrink'] },
  { synth: 'gong', name: 'Gong', triggers: ['times up', 'wrap it up', 'get off the stage', 'the end', 'next comedian', 'terrible', 'worst'] },
  { synth: 'recordScratch', name: 'Record scratch', triggers: ['wait what', 'hold on', 'hang on', 'what did you say', 'say that again', 'excuse me', 'stop', 'im sorry what'] },
  { synth: 'siren', name: 'Siren', triggers: ['police', 'cops', 'arrested', 'jail', 'prison', 'illegal', 'drugs', 'cocaine', 'drunk', 'dui', 'hospital'] },
  { synth: 'tada', name: 'Ta-da', triggers: ['magic', 'magician', 'surprise', 'finished', 'i did it', 'finally', 'introducing', 'welcome'] },
  { synth: 'heartbeat', name: 'Heartbeat', triggers: ['nervous', 'scared', 'heart', 'anxiety', 'first time', 'love', 'terrified', 'panic'] },
]

export function starterClips(): Clip[] {
  return STARTERS.map((s, i) => ({
    id: `starter-${s.synth}`,
    name: s.name,
    triggers: s.triggers,
    volume: 1,
    pinned: s.pinned ?? false,
    synth: s.synth,
    createdAt: i,
  }))
}
