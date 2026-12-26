import { mkdir, copyFile, readFile } from "node:fs/promises";
import { chromium } from "playwright";
const locales = JSON.parse(await readFile("../shared/locales/locales.json","utf8"));
const browser = await chromium.launch({channel:"chromium"});
try {
 const page = await browser.newPage({viewport:{width:1200,height:630}});
 const font = (await readFile("assets/fonts/display.ttf")).toString("base64");
 for(const lang of ["ja","en"]){
  const dir = "../apps/web/public/showcase/"+lang;
  await mkdir(dir,{recursive:true});
  await copyFile("output/video/Social-"+lang+".mp4",dir+"/demo.mp4");
  const phones = [];
  for(const key of ["work","trip","personal","calendar"]){
   const platform = key==="calendar"?"ipad":"iphone";
   const file = "assets/screenshots/"+platform+"-"+lang+"/"+key+".png";
   await copyFile(file,dir+"/"+key+".png");
   if(platform==="iphone") phones.push((await readFile(file)).toString("base64"));
  }
  await page.setContent(`<style>
  @font-face{font-family:display;src:url(data:font/ttf;base64,${font})}
  body{background:#f9fafb;color:#111827;font:40px display;margin:0;padding:130px 72px}
  h1{white-space:pre-line;font:86px/1.16 display;letter-spacing:-.05em;margin:50px 0}
  img{position:absolute;width:248px;top:40px;left:754px;border:6px solid #111827;border-radius:44px}
  img:first-of-type{transform:translateX(-136px) rotate(-8deg) scale(.85)}
  img:nth-of-type(2){transform:translateX(136px) rotate(8deg) scale(.85)}
  </style>Lightlist<h1>${locales[lang].pages.index.headline}</h1>${phones.map(p=>'<img src="data:image/png;base64,'+p+'">').join("")}`);
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:dir+"/og.png"});
 }
} finally {await browser.close()}
