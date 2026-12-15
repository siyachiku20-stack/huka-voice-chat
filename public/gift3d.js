/* HUKA VOICE CHAT - PROCEDURAL 3D GIFT SHOWCASE
   Three.js based lightweight 3D models, animated locally in every room client.
*/
(function () {
  "use strict";
  let renderer, scene, camera, root, frame = 0, active = false;
  let mainModel, secondary = [];
  const clock = { start: 0 };
  const $ = id => document.getElementById(id);

  function mat(color, metalness = 0.25, roughness = 0.42) {
    return new THREE.MeshStandardMaterial({ color, metalness, roughness });
  }
  function mesh(geometry, material, parent = root) {
    const item = new THREE.Mesh(geometry, material);
    item.castShadow = true; item.receiveShadow = true;
    parent.add(item); return item;
  }
  function box(w,h,d,color,parent=root) {
    return mesh(new THREE.BoxGeometry(w,h,d),mat(color),parent);
  }
  function sphere(r,color,parent=root, sx=1, sy=1, sz=1) {
    const item=mesh(new THREE.SphereGeometry(r,24,16),mat(color),parent);
    item.scale.set(sx,sy,sz); return item;
  }
  function cylinder(rt,rb,h,color,parent=root,segments=24) {
    return mesh(new THREE.CylinderGeometry(rt,rb,h,segments),mat(color),parent);
  }
  function rod(a,b,r,color,parent=root) {
    const start=new THREE.Vector3(...a), end=new THREE.Vector3(...b);
    const direction=new THREE.Vector3().subVectors(end,start);
    const item=mesh(new THREE.CylinderGeometry(r,r,direction.length(),12),mat(color),parent);
    item.position.copy(start).add(end).multiplyScalar(.5);
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
    return item;
  }
  function ring(radius,tube,color,parent=root) {
    return mesh(new THREE.TorusGeometry(radius,tube,12,48),mat(color,0.8,0.2),parent);
  }
  function makeCricketer() {
    const g=new THREE.Group(); root.add(g);
    const skin=mat(0xd99a70), shirt=mat(0x6b35c9), pants=mat(0x20253d), batMat=mat(0xc58a45);
    const torso=mesh(new THREE.CapsuleGeometry(.22,.52,5,12),shirt,g); torso.position.y=.72;
    const head=mesh(new THREE.SphereGeometry(.19,20,16),skin,g); head.position.set(0,1.35,0);
    const helmet=mesh(new THREE.SphereGeometry(.205,20,12,0,Math.PI*2,0,Math.PI/2),mat(0x252b43),g); helmet.position.set(0,1.42,0);
    rod([-.12,.43,0],[-.2,.08,.02],.09,0x20253d,g);
    rod([.12,.43,0],[.24,.08,.02],.09,0x20253d,g);
    const arm=rod([-.18,.95,0],[-.43,.7,.03],.065,0xd99a70,g);
    rod([.18,.95,0],[.38,.72,.03],.065,0xd99a70,g);
    const bat=box(.09,.9,.1,0xc58a45,g); bat.position.set(.53,.91,.03); bat.rotation.z=-.48; bat.name="cricketBat";
    const ball=sphere(.085,0xff303d,g); ball.position.set(-.65,.55,.2); ball.name="cricketBall";
    g.userData.kind="cricket"; return g;
  }
  function makeCar(royal=false) {
    const g=new THREE.Group(); root.add(g);
    const paint=mat(royal?0x8d1c64:0x182c55,.85,.2);
    const body=mesh(new THREE.BoxGeometry(2.25,.48,.9),paint,g); body.position.y=.48;
    const cabin=mesh(new THREE.BoxGeometry(1.05,.48,.78),mat(royal?0xf1c75b:0x9bc8e8,.7,.18),g); cabin.position.set(-.12,.91,0);
    for(const x of [-.72,.72]) for(const z of [-.48,.48]) {
      const wheel=cylinder(.24,.24,.13,0x15151b,g,24); wheel.rotation.x=Math.PI/2; wheel.position.set(x,.25,z);
      wheel.name="carWheel";
      const hub=cylinder(.11,.11,.145,0xb9bdc8,g,20); hub.rotation.x=Math.PI/2; hub.position.set(x,.25,z);
    }
    const bumper=box(.12,.13,.94,0xd7d9e2,g); bumper.position.set(1.14,.37,0);
    if(royal){ const crown=sphere(.18,0xf4c94f,g,1,.45,1); crown.position.set(-.2,1.25,0); }
    g.userData.kind="car"; return g;
  }
  function makeHelicopter() {
    const g=new THREE.Group(); root.add(g);
    const body=sphere(.48,0x8a2fc4,g,1.55,.78,.8); body.position.y=.55;
    const nose=sphere(.28,0x9eddf4,g,1,.72,.86); nose.position.set(.55,.62,0);
    const tail=box(.9,.1,.12,0x8a2fc4,g); tail.position.set(-.95,.72,0);
    const fin=box(.16,.42,.12,0xf0c84b,g); fin.position.set(-1.35,.9,0);
    const rotor=box(2.05,.035,.09,0xe7e9f2,g); rotor.position.set(-.1,1.12,0); rotor.name="heliRotor";
    const rear=box(.85,.025,.06,0xe7e9f2,g); rear.position.set(-1.38,.83,0); rear.name="tailRotor";
    rod([-.35,.16,-.48],[-.35,.16,.48],.035,0xd6d8e5,g);
    rod([.45,.16,-.48],[.45,.16,.48],.035,0xd6d8e5,g);
    g.userData.kind="heli"; return g;
  }
  function makePremiumCar(royal=false) {
    const g=new THREE.Group(); root.add(g);
    const paint=mat(royal?0x780d45:0x101b32,.94,.16);
    const chrome=mat(0xdce4f2,.95,.16), glass=mat(0x182c43,.72,.12);
    const rubber=mat(0x090b12,.05,.82), gold=mat(0xd9ad55,.86,.2);
    const body=mesh(new THREE.BoxGeometry(2.75,.48,1.18),paint,g); body.position.y=.56;
    const hood=mesh(new THREE.BoxGeometry(.88,.25,1.12),paint,g); hood.position.set(.91,.76,0);
    const rear=mesh(new THREE.BoxGeometry(.58,.3,1.1),paint,g); rear.position.set(-1.02,.73,0);
    const cabin=mesh(new THREE.BoxGeometry(1.48,.62,1.02),glass,g); cabin.position.set(-.12,1.04,0);
    const roof=mesh(new THREE.BoxGeometry(.92,.09,.98),paint,g); roof.position.set(-.12,1.37,0);
    const grille=mesh(new THREE.BoxGeometry(.12,.38,.54),chrome,g); grille.position.set(1.39,.61,0);
    for(let z=-.21;z<=.22;z+=.07){const slat=mesh(new THREE.BoxGeometry(.025,.34,.012),mat(0x6d7585,.9,.2),g);slat.position.set(1.46,.61,z);}
    const badge=sphere(.055, gold,g,1,.35,1);badge.position.set(1.48,.84,0);
    for(const z of [-.42,.42]){
      const lamp=mesh(new THREE.BoxGeometry(.07,.18,.24),mat(0xeaf4ff,.35,.12),g);lamp.position.set(1.39,.79,z);
      const tail=mesh(new THREE.BoxGeometry(.07,.16,.2),mat(0xe22b52),g);tail.position.set(-1.4,.72,z);
    }
    const wheels=[];
    for(const x of [-.91,.94]) for(const z of [-.61,.61]){
      const wheel=cylinder(.31,.31,.18,rubber,g,40);wheel.rotation.x=Math.PI/2;wheel.position.set(x,.32,z);wheel.name="carWheel";wheels.push(wheel);
      const rim=cylinder(.2,.2,.195,chrome,g,32);rim.rotation.x=Math.PI/2;rim.position.set(x,.32,z);
      const hub=cylinder(.075,.075,.205,gold,g,24);hub.rotation.x=Math.PI/2;hub.position.set(x,.32,z);
      for(let k=0;k<8;k++){const spoke=box(.025,.29,.025,chrome,g);spoke.position.set(x,.32,z);spoke.rotation.z=k*Math.PI/4;}
    }
    for(const x of [-.42,.2]){const door=mesh(new THREE.BoxGeometry(.012,.38,.012),chrome,g);door.position.set(x,.73,.595);}
    if(royal){const crown=mesh(new THREE.ConeGeometry(.16,.28,5),gold,g);crown.position.set(-.12,1.55,0);crown.rotation.z=Math.PI;}
    g.userData.kind="car";return g;
  }
  function makeGoldenLion() {
    const g=new THREE.Group();root.add(g);
    const gold=mat(0xc58a25,.78,.28), mane=mat(0x9c5418,.72,.34), dark=mat(0x28140d,.15,.5);
    const body=sphere(.48,gold,g,1.35,.85,.82);body.position.set(-.12,.05,0);
    const chest=sphere(.43,gold,g,1,.95,.9);chest.position.set(.42,.12,0);
    const head=sphere(.42,gold,g,1,.95,.88);head.position.set(.48,.72,0);
    const maneCore=sphere(.53,mane,g,1.05,1.08,.98);maneCore.position.set(.42,.72,-.02);
    const face=sphere(.29,gold,g,.95,1,.78);face.position.set(.53,.76,.34);
    for(let i=0;i<14;i++){const a=i*Math.PI*2/14;const tuft=mesh(new THREE.ConeGeometry(.13,.34,7),mat(i%2?0xb97820:0x8d4718),g);tuft.position.set(.42+Math.cos(a)*.43,.72+Math.sin(a)*.43,.02);tuft.rotation.z=-a+Math.PI/2;}
    for(const x of [.35,.7]){const ear=sphere(.13,mane,g);ear.position.set(x,.99,.05);}
    for(const x of [.42,.65]){const eye=sphere(.045,0x130d08,g);eye.position.set(x,.82,.59);}
    const nose=sphere(.09,dark,g,1,.7,.7);nose.position.set(.55,.62,.61);
    for(const x of [-.42,.32]){const leg=mesh(new THREE.CylinderGeometry(.12,.15,.62,16),gold,g);leg.position.set(x,-.42,.05);const paw=sphere(.16,gold,g,1,.6,1);paw.position.set(x,-.73,.08);}
    const tail=rod([-.55,.2,0],[-.95,.62,0],.045,gold,g);const tip=sphere(.13,mane,g);tip.position.set(-.98,.66,0);
    g.userData.kind="lion";return g;
  }
  function makeRoyalPalace() {
    const g=new THREE.Group();root.add(g);
    const gold=mat(0xd7a83f,.86,.2), wall=mat(0x8d2a70,.62,.3), light=mat(0xffdca0,.25,.22);
    const base=box(2.3,.18,1.35,gold,g);base.position.y=-.67;
    const hall=box(1.25,1.18,.86,wall,g);hall.position.y=-.02;
    const roof=mesh(new THREE.ConeGeometry(.9,.72,4),gold,g);roof.position.y=.94;roof.rotation.y=Math.PI/4;
    for(const x of [-.88,.88])for(const z of [-.42,.42]){
      const tower=cylinder(.2,.25,1.45,wall,g,12);tower.position.set(x,.05,z);
      const cap=mesh(new THREE.ConeGeometry(.28,.55,8),gold,g);cap.position.set(x,1.05,z);
      const finial=sphere(.08,light,g);finial.position.set(x,1.36,z);
      const window=mesh(new THREE.BoxGeometry(.09,.34,.025),light,g);window.position.set(x,.22,z+.21);
    }
    const arch=mesh(new THREE.TorusGeometry(.29,.065,12,32,Math.PI),gold,g);arch.position.set(0,-.37,.445);arch.rotation.z=Math.PI;
    const door=box(.48,.52,.06,mat(0x32122e),g);door.position.set(0,-.42,.46);
    for(let i=0;i<5;i++){const step=box(1.1-i*.14,.08,.22,gold,g);step.position.set(0,-.76-i*.08,.65+i*.11);}
    g.userData.kind="palace";return g;
  }
  function makeThemedGift(name, icon, seed) {
    const n=name.toLowerCase(), hue=(seed*47)%360;
    const color=new THREE.Color().setHSL(hue/360,.72,.55);
    const gold=0xf4c84a;
    let g=new THREE.Group(); root.add(g);
    if(/rose|flower|blossom|swan/.test(n)){
      const stem=rod([0,-.8,0],[0,.25,0],.035,0x32965b,g);
      for(let i=0;i<5;i++){const p=sphere(.22, /swan/.test(n)?0xffffff:color,g,1,.62,1); const a=i*Math.PI*2/5;p.position.set(Math.cos(a)*.18,.48+Math.sin(a)*.12,Math.sin(a)*.18);}
      const center=sphere(.12,gold,g);center.position.y=.48;
    } else if(/car|rolls|garage|vehicle/.test(n)) {
      g.removeFromParent(); return makeCar(/royal/.test(n));
    } else if(/helicopter/.test(n)){g.removeFromParent();return makeHelicopter();}
    else if(/cricket/.test(n)){g.removeFromParent();return makeCricketer();}
    else if(/plane|fighter|spaceship|rocket|voyage/.test(n)){
      const hull=cylinder(.13,.22,1.25,0xd9e4f4,g); hull.rotation.z=Math.PI/2;
      const nose=sphere(.16,0xe84b72,g,1,.7,.7);nose.position.x=.72;
      const wing=box(.48,.06,.95,color,g);wing.position.x=-.05;
      const fin=box(.28,.3,.08,gold,g);fin.position.set(-.48,.18,0);
    } else if(/ring|jewel|diamond|crystal|rolex|watch/.test(n)){
      const r=ring(.52,.11,gold,g);r.rotation.x=Math.PI/2;
      const gem=mesh(new THREE.OctahedronGeometry(.28),mat(color,1,.12),g);gem.position.y=.2;
    } else if(/cake|birthday|chocolate/.test(n)){
      const base=cylinder(.58,.58,.42,color,g,48);base.position.y=-.2;
      const top=cylinder(.48,.48,.12,0xffd8e9,g,48);top.position.y=.08;
      for(let i=0;i<3;i++){const candle=cylinder(.035,.035,.34,gold,g,12);candle.position.set((i-1)*.23,.3,0);}
    } else if(/castle|palace|throne|palki|temple/.test(n)){
      const pl=box(1.25,.22,.8,gold,g);pl.position.y=-.55;
      for(let i=0;i<4;i++){const x=(i%2?1:-1)*.42,z=(i<2?1:-1)*.25;const tower=cylinder(.17,.2,.95,color,g,8);tower.position.set(x,.02,z);const roof=mesh(new THREE.ConeGeometry(.24,.38,8),mat(gold),g);roof.position.set(x,.68,z);}
      const seat=box(.55,.7,.5,color,g);seat.position.set(0,-.05,0);
    } else if(/money|coin|treasure|tycoon|gun/.test(n)){
      for(let i=0;i<5;i++){const coin=cylinder(.23,.23,.07,gold,g,32);coin.rotation.x=Math.PI/2;coin.position.set(Math.cos(i*1.25)*.38,(i%2)*.22,Math.sin(i*1.25)*.3);coin.name="spinCoin";}
      const bag=sphere(.42,0x32a86b,g,.9,1.05,.72);bag.position.y=-.22;
    } else if(/bear|teddy|lion|angel/.test(n)){
      const body=sphere(.38,color,g,1,.9,.8);body.position.y=-.12;
      const head=sphere(.3,color,g);head.position.y=.42;
      for(const x of [-.2,.2]){const ear=sphere(.13,color,g);ear.position.set(x,.68,0);}
      const eye1=sphere(.035,0x17131d,g);eye1.position.set(-.1,.47,.26);
      const eye2=sphere(.035,0x17131d,g);eye2.position.set(.1,.47,.26);
    } else if(/guitar|piano|drum|band|music/.test(n)){
      const body=sphere(.42,color,g,.8,1.2,.25);body.position.y=-.2;
      const neck=box(.12,.95,.12,0x9a6538,g);neck.position.set(.3,.55,0);neck.rotation.z=-.18;
      const strings=rod([-.2,-.6,.27],[.3,1,.1],.018,gold,g);
    } else if(/boat|cruise|ship/.test(n)){
      const hull=mesh(new THREE.ConeGeometry(.58,1.4,4),mat(color),g);hull.rotation.z=-Math.PI/2;hull.position.y=-.25;
      const deck=box(.7,.42,.48,0xf4e8d4,g);deck.position.y=.18;
      const mast=rod([0,.35,0],[0,1.15,0],.035,gold,g);
      const sail=mesh(new THREE.ConeGeometry(.42,.7,3),mat(0xffffff),g);sail.position.set(.12,.82,0);sail.rotation.z=-.25;
    } else if(/heart|love|romance|kiss|confession|couple|friend/.test(n)){
      const h=sphere(.5,0xf04b91,g,1,.9,.55);h.position.y=.05;
      const h2=sphere(.5,0xf04b91,g,1,.9,.55);h2.position.y=.05;h2.rotation.z=Math.PI;
      const gem=mesh(new THREE.OctahedronGeometry(.23),mat(gold,1,.15),g);gem.position.z=.45;gem.position.y=.1;
    } else if(/shoe|slipper|dress|sari|lungi|lipstick|makeup|cologne/.test(n)){
      const base=box(.42,.95,.18,color,g);base.position.y=-.05;base.rotation.z=-.25;
      const cap=cylinder(.14,.14,.25,gold,g);cap.position.y=.58;
      const gem=sphere(.13,0xffffff,g);gem.position.set(.12,.2,.16);
    } else {
      const gift=box(.9,.78,.72,color,g);
      const ribbon=box(.14,.84,.76,gold,g);
      const ribbon2=box(.94,.14,.76,gold,g);
      const bow1=sphere(.2,gold,g,1,.55,.5);bow1.position.set(-.18,.55,0);
      const bow2=sphere(.2,gold,g,1,.55,.5);bow2.position.set(.18,.55,0);
      gift.rotation.y=(seed%5)*.12;
    }
    g.userData.kind="generic";
    return g;
  }
  function setup() {
    if(renderer) return true;
    const host=$("liveGiftScene");
    if(!host || !window.THREE) return false;
    try {
      renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.7));
      const stageWidth = Math.max(280, host.clientWidth || window.innerWidth || 320);
      const stageHeight = Math.max(300, host.clientHeight || Math.round(window.innerHeight * 0.58));
      renderer.setSize(stageWidth, stageHeight, false);
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      renderer.domElement.className="huka-3d-canvas";
      host.replaceChildren(renderer.domElement);
      scene=new THREE.Scene();
      camera=new THREE.PerspectiveCamera(34, stageWidth/stageHeight, .1, 100);
      camera.position.set(0,2.0,6.1);camera.lookAt(0,.05,0);
      scene.add(new THREE.HemisphereLight(0xffffff,0x41205c,2));
      const key=new THREE.DirectionalLight(0xffffff,2.2);key.position.set(3,5,5);scene.add(key);
      const rim=new THREE.PointLight(0xff55cf,2,10);rim.position.set(-3,2,2);scene.add(rim);
      const floor=mesh(new THREE.CircleGeometry(2.5,64),new THREE.MeshStandardMaterial({color:0x32124d,metalness:.65,roughness:.3,transparent:true,opacity:.7}),scene);
      floor.rotation.x=-Math.PI/2;floor.position.y=-1.05;
      const halo=mesh(new THREE.TorusGeometry(1.55,.025,10,80),mat(0xff67d5),scene);halo.rotation.x=Math.PI/2;halo.position.y=-1;
      return true;
    } catch(error){console.warn("Huka 3D renderer unavailable",error);return false;}
  }
  function render(event) {
    const host=$("liveGiftScene");
    if(!setup()) return false;
    if(root){scene.remove(root);root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}});}
    root=new THREE.Group();scene.add(root);secondary=[];
    const name=String(event.giftName||event.gift||"Gift");
    const seed=Array.from(name).reduce((v,ch)=>((v*31)+ch.charCodeAt(0))>>>0,7);
    if(/cricket/i.test(name)) mainModel=makeCricketer();
    else if(/helicopter/i.test(name)) mainModel=makeHelicopter();
    else if(/rolls|car|garage/i.test(name)) mainModel=makePremiumCar(/royal|diamond/i.test(name));
    else if(/lion/i.test(name)) mainModel=makeGoldenLion();
    else if(/palace|throne|golden boss|luxury entrance/i.test(name)) mainModel=makeRoyalPalace();
    else mainModel=makeThemedGift(name,event.giftIcon||"🎁",seed);
    const targetScale = /cricket/i.test(name) ? 1.18 : 1.3;
    mainModel.scale.setScalar(.02);
    mainModel.position.y=-.12;
    mainModel.rotation.y=-.25;
    clock.start=performance.now();active=true;
    if(frame)cancelAnimationFrame(frame);
    const animate=now=>{
      if(!active||!renderer)return;
      const t=(now-clock.start)/1000;
      const intro = Math.min(1, t / .85);
      const eased = 1 - Math.pow(1 - intro, 3);
      mainModel.scale.setScalar(targetScale * eased);
      mainModel.rotation.y=-.25+Math.sin(t*1.3)*.22;
      mainModel.position.y=-.12+eased*.17+Math.sin(t*2.2)*.09;
      mainModel.traverse(o=>{
        if(o.name==="carWheel")o.rotation.x=t*4;
        if(o.parent?.userData?.kind==="lion" && o.name==="") o.rotation.y=Math.sin(t*1.8)*.03;
        if(o.name==="heliRotor"||o.name==="tailRotor")o.rotation.y=t*18;
        if(o.name==="spinCoin")o.rotation.y=t*2.4;
        if(o.name==="cricketBall"){o.position.x=-.65+Math.max(0,Math.sin(t*2.3))*1.25;o.position.y=.55+Math.abs(Math.sin(t*2.3))*1.05;}
        if(o.name==="cricketBat")o.rotation.z=-.48+Math.sin(t*2.3)*.85;
      });
      renderer.render(scene,camera);
      frame=requestAnimationFrame(animate);
    };
    animate(performance.now());
    return true;
  }
  function stop(){active=false;if(frame)cancelAnimationFrame(frame);}
  window.addEventListener("resize",()=>{if(!renderer||!camera)return;const host=$("liveGiftScene");const w=Math.max(280,host?.clientWidth||320);const h=Math.max(300,host?.clientHeight||Math.round(window.innerHeight*.58));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();});
  window.HukaGift3D={render,stop};
})();