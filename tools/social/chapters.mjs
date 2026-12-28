// Each entry seeks to a cut. The still is a later frame within the same
// chapter so the index can show readers where that route leads.
export const chapters=[
  [0,13.98,'Omarchy City','From the Dell XPS 15 to street level'],
  [19,20.6,'Crash Clinic','Find the fault and test a fix'],
  [26.25,27.16,'Plugin Workshop','Build a live departure board'],
  [30.875,33.3,'Sky Gallery','Ride the lift to the twelfth floor'],
  [34.375,39.25,'Amber Line','Travel between four stations'],
  [40,49.14,'Memory Gardens','An HP Z8 running Windows'],
  [49.625,56.65,'Glasshouse','Light up 24 memory modules'],
  [60,64.4,'Silicon Quay','A waterfront built on Apple silicon'],
  [67.25,70.31,'Sound Lab','Hear the speaker array'],
  [72.75,78.68,'Light Room','See the aperture open'],
  [80,86.75,'Board View','Inspect 418 components'],
  [89.875,95.96,'Compute Exchange','Eight towers on an NVIDIA DGX H100'],
  [98.375,109.12,'Halo Pavilion','Unfold the AMD Ryzen AI Halo crown'],
  [112,118.42,'Autonomy Bay','Trace both FSD processors at Vision Plaza'],
  [121.625,126.77,'Cybercab','Call a two-seat ride by phone'],
  [136.5,147.04,'Starlink Port','Follow the beam from Orbital Exchange into space'],
  [154,169.28,'Theme Studio','Turn the skyline into an Omarchy theme']
].map(([at,still,title,description])=>({at,still,title,description}))

export const trailerChapters=[
  [0,6.95,'Omarchy City','See the processor rise into a tower'],
  [9.5,10.3,'Copper streets','Walk with the courier and catch the tram'],
  [12.5,14.86,'Memory Gardens','Open the flower inside the Glasshouse'],
  [15,17.4,'Silicon Quay','Watch the iris in the roof'],
  [17.5,19.9,'Compute Exchange','Follow a workload across eight towers'],
  [20,22.4,'Halo Pavilion','Watch sixteen copper fins unfold'],
  [22.5,24.4,'Autonomy Bay','The twin processors at Vision Plaza'],
  [24.5,25.7,'Cybercab','Two seats and a view of the route'],
  [30,33.3,'Starlink Port','Follow a signal into orbit'],
  [36.75,40.63,'Cobalt Night','See a new theme spread through the city'],
].map(([at,still,title,description])=>({at,still,title,description}))

export const timecode=t=>[Math.floor(t/60),Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':')

// Use the same cut list for native MP4 chapter controls and the viewing page.
export function chapterMetadata(duration){
  const escape=t=>t.replace(/[\\=;#\n]/g,'\\$&')
  return ';FFMETADATA1\n'+chapters.map(({at,title},i)=>[
    '[CHAPTER]','TIMEBASE=1/1000',
    'START='+Math.round(at*1000),
    'END='+Math.round((chapters[i+1]?.at??duration)*1000),
    'title='+escape(title),''
  ].join('\n')).join('')
}
