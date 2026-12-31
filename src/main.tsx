import { render } from 'preact';
import { App } from './app';
import { load } from './data/store';
import { registerWorker } from './pwa';
import './styles.css';

render(<App />, document.getElementById('app')!);
load().then(registerWorker);
