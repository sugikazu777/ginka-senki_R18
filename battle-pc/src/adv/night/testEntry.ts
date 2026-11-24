import '../style.css';
import {afterDinnerMenu,playReturnEvent} from '../postBattle';
async function run(){
 if(new URLSearchParams(location.search).get('event')==='lilia-night-02')await playReturnEvent('lilia-night-02','victory');
 await afterDinnerMenu();
 location.href='./play/index.html';
}
void run();
