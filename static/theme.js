/* Aplica o tema escolhido (Configurações → Tema) antes de desenhar, sem piscar o tema errado.
   Script clássico e síncrono no <head>, antes do style.css (arquivo próprio por causa do CSP).
   Também recusa rodar dentro de um <iframe> de outro site (proteção contra clickjacking: o GitHub
   Pages não deixa mandar X-Frame-Options/frame-ancestors, e frame-ancestors não vale em <meta>). */
if(window.top!==window.self){
  document.documentElement.style.display="none";
  try{window.top.location=location.href}catch(e){}
}
try{var t=localStorage.getItem("lembra-tema");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}
