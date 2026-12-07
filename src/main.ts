import './style.css';
import { loadSave } from './save';
import { SoundEngine } from './audio';
import { SpaceForceUI } from './ui/app';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const fxLayer = document.getElementById('fx-layer');
const uiLayer = document.getElementById('ui-layer');

if (!canvas || !fxLayer || !uiLayer) {
  throw new Error('Space Force root DOM elements missing');
}

const save = loadSave();
const audio = new SoundEngine();
new SpaceForceUI(uiLayer, fxLayer, save, audio, canvas);
