import { render } from 'preact';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import './styles.css';
import { App } from './App';

render(<App />, document.getElementById('app')!);
