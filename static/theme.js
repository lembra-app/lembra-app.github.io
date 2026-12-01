/* Aplica o tema escolhido (Configurações → Tema) antes de desenhar, sem piscar o tema errado.
   Script clássico e síncrono no <head>, antes do style.css (arquivo próprio por causa do CSP). */
try{var t=localStorage.getItem("lembra-tema");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}
