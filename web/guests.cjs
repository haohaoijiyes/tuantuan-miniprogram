// Small, self-contained animal portraits for the dining room.
const ink = '#68392f', pink = '#ffabb0', dark = '#483343', white = '#fff9ec'
const oval = (x,y,w,h,c,s=0) => '<ellipse cx="'+x+'" cy="'+y+'" rx="'+w+'" ry="'+h+'" fill="'+c+'" stroke-width="'+s+'"/>'
const path = (d,c='none',s=3) => '<path d="'+d+'" fill="'+c+'" stroke-width="'+s+'"/>'
const pair = shape => shape + '<g transform="translate(120 0) scale(-1 1)">'+shape+'</g>'
const ear = (c,inside=pink) => pair(oval(28,31,16,15,c,4)+oval(28,31,9,8,inside))
const antlers = pair(path('M36 33L28 8M31 20L19 16','none',6))
const petals = Array.from({length:12},(_,i)=>'<g transform="rotate('+i*30+' 60 60)">'+oval(60,24,14,13,white,3)+'</g>').join('')
const beak = path('M48 67Q60 55 72 67Q60 80 48 67Z','#ffb139')
const muzzle = oval(60,69,17,12,white) + path('M55 64Q60 62 65 64Q60 73 55 64',ink,2)+path('M52 70Q56 75 60 70Q64 75 68 70','none',2.5)
const face = (c,ears,details='',mouth=muzzle,collar='#ee796c') =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 116"><g stroke="'+ink+'" stroke-linecap="round" stroke-linejoin="round">'+
  oval(60,99,31,21,collar,4)+ears+path('M15 62C15 6 105 6 105 62C115 107 5 107 15 62Z',c,4)+details+
  pair(oval(29,71,8,4,pink)+oval(40,58,5.1,6.7,dark)+oval(38.5,55,1.9,2,white))+
  mouth+pair(oval(32,104,11,8,c,3))+'</g></svg>'
module.exports = {
  bear:face('#d99961',ear('#d99961','#ffce93')),
  bunny:face(white,pair(oval(33,26,12,24,white,4)+oval(33,26,6,18,pink)),'',muzzle,'#ae96ed'),
  dog:face('#ffdfab','',pair(path('M34 28C12 14 -5 73 14 69Q27 67 34 28Z','#b56746')),muzzle,'#75beae'),
  panda:face(white,ear(dark,dark),pair(oval(39,58,13,13,'#685158')),muzzle,'#88bf74'),
  deer:face('#e4a470',antlers+ear('#e4a470'),pair(oval(45,38,4,4,white)+oval(55,32,3,3,white))),
  penguin:face('#60759b','',path('M19 68Q23 21 60 47Q97 21 101 68C101 99 19 99 19 68',white,0),beak,'#75beae'),
  fox:face('#ff9953',pair(path('M18 49Q9 28 15 10Q35 15 43 32','#ff9953',4)+path('M21 36L20 20L33 29',white,0)),
    path('M16 62Q42 59 60 70Q78 59 104 62C111 103 9 103 16 62',white,0),muzzle,'#5a9596'),
  pig:face('#ffcbc3',ear('#ffcbc3'),'',oval(60,70,14,9,'#ff999b',3)+pair(oval(55,70,2,3,ink))),
  sheep:face('#ffebc5',petals+pair(oval(15,53,11,9,'#e8996b',3)),path('M24 39Q19 22 38 21Q43 4 60 15Q76 4 82 21Q101 22 96 39Q86 47 76 41Q60 54 44 41Q34 47 24 39Z',white),muzzle,'#93bddd'),
  duck:face('#ffe283',path('M57 27Q39 15 54 9Q63 9 66 23','#ffc653'),'',beak,'#71ba99'),
  hen:face(white,path('M43 27Q28 11 48 14Q60 -6 72 14Q92 11 77 27','#ff7774'),oval(60,76,7,9,'#fa7774',2),beak),
  cow:face(white,pair(path('M40 38Q15 27 24 8Q29 21 42 22Z','#ffca71')+oval(16,42,12,9,'#92523b',3)),
    path('M21 43Q33 18 63 23Q75 42 50 41Q33 53 21 43','#9e5b44',0),oval(60,74,23,13,'#ffa997',3)+pair(oval(53,72,2,3,ink)))
}
