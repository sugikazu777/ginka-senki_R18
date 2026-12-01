import '../style.css';
import {afterDinnerMenu,playReturnEvent} from '../postBattle';
async function run(){
 const event=new URLSearchParams(location.search).get('event');
 if(event==='stage1-dinner'){
  await playReturnEvent('stage1-dinner','victory');
 }else{
  if(event==='lilia-night-02')await playReturnEvent('lilia-night-02','victory');
  await afterDinnerMenu();
 }
 location.assign('./chapter01.html');
}
void run();
