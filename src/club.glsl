uniform vec3 uBalls[22];
#ifndef SNOOKER_LOW
uniform vec3 uPaint[22];
#endif
uniform vec4 uStick,uMark;
uniform vec3 uZone,uLine,uCloth;
uniform sampler2D uBaize;
uniform vec4 uPaths[6]; // white xy, object ball zw
uniform float uGuide;
uniform bool uBackdrop;
uniform vec2 uStops;
float grain(vec2 p){
  vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float fibre(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
}
float stroke(float d,float w,float aa){return 1.-smoothstep(w-aa,w+aa,abs(d));}
// Sample in table metres. Fine raised fibres merge into soft clumps at
// grazing angles, with a slight change in sheen looking against the nap.
float wool(vec3 p,vec3 eye,bool bed){
  vec2 q=p.xz;
  if(!bed)q=abs(p.x)-.889>abs(p.z)-1.7845?vec2(abs(p.x)-p.y,p.z):vec2(abs(p.z)-p.y,p.x);
#ifdef SNOOKER_LOW
  return 1.035+.56*(texture(uBaize,q*1.6).r-.5);
#else
  float fine=texture(uBaize,q*vec2(4.15,3.8)).r-.5;
  float tufts=texture(uBaize,mat2(1.54,.21,-.21,1.54)*q+.36).r-.5;
  float pile=texture(uBaize,mat2(.31,-.18,.18,.31)*q+.73).r-.5;
  return 1.035+.59*fine+.31*tufts+.11*pile+.022*eye.z;
#endif
}
float lineTo(vec2 a,vec2 b,vec2 p,float w,float aa){
  vec2 v=b-a;
  float t=clamp(dot(p-a,v)/max(dot(v,v),.0000001),0.,1.);
  return stroke(length(p-a-t*v),w,aa);
}
vec3 stopMarker(vec3 col,float d,float aa){
  float radius=max(.009,1.9*aa);
  col=mix(col,vec3(.07,.025,.005),stroke(d,radius+max(.002,aa),aa));
  return mix(col,vec3(1.7,.76,.10),stroke(d,radius,aa));
}
vec3 guide(vec2 p,vec3 col,float aa){
  vec2 origin=uBalls[0].xz;
  float dist=length(p-origin);
  float mask=lineTo(origin,uLine.xz,p,.0016+aa*.35,aa);
  mask*=smoothstep(.032,.054,dist)*(.27+.6*stroke(fract(dist*20.)-.5,.29,aa*12.));
  if(uGuide==1.)return mix(col,vec3(1.,.97,.78),mask);
  if(uLine.y==0.){
    return stopMarker(mix(col,vec3(1.,.62,.16),mask),length(p-uLine.xz),aa);
  }
  mask=max(mask,.77*stroke(length(p-uLine.xz)-.02625,.0013+.38*aa,aa));
  float stopDist=10.;
  if(uGuide==3.){
    for(int i=1;i<6;i++){
      vec4 a=uPaths[i-1],b=uPaths[i];
      mask=max(mask,.48*lineTo(a.xy,b.xy,p,.0014+aa*.33,aa));
      mask=max(mask,.72*lineTo(a.zw,b.zw,p,.0016+aa*.33,aa));
    }
    // Shorter paths repeat their endpoint in the remaining slots.
    if(uStops.x>0.)stopDist=distance(p,uPaths[5].xy);
    if(uStops.y>0.)stopDist=min(stopDist,distance(p,uPaths[5].zw));
  }
  col=mix(col,uLine.y<0.?vec3(1.,.34,.15):vec3(1.,.97,.78),mask);
  return stopMarker(col,stopDist,aa);
}
float occlusion(vec3 point,vec3 n){
  vec2 p=point.xz;
#ifdef SNOOKER_LOW
  float shade=contactVisibility(point,n);
#else
  float shade=1.;
  for(int i=0;i<22;i++){
    vec2 delta=p-uBalls[i].xz;
    float dd=dot(delta,delta);
    if(dd<.015 && uBalls[i].y>0.){
      // Three pools of light, plus a tight contact core.
      vec2 q=delta-.021*uBalls[i].xz;
      float lobes=0.;
      for(int j=-1;j<=1;j++){
        vec2 d=q+vec2(0.,float(j)*.023);
        lobes+=1.-smoothstep(.009,.044,length(d));
      }
      shade*=max(.05,(1.-.255*lobes)*(1.-.98*exp(-dd*3250.))*(1.-.23*exp(-dd*480.)));
    }
  }
#endif
  if(!uBackdrop && dot(uStick.zw,uStick.zw)>.5){
    // The light spreads along the cue as well as across it. Centre each
    // penumbra on the projected end of the tilted shaft.
    const float shaft=1.45*cos(.085);
    vec2 q=p-uStick.xy;
    float d=dot(q,uStick.zw);
    float width=.014+.046*clamp(d,0.,shaft);
    float fade=1.6*width;
    float ends=smoothstep(-fade,fade,min(d,shaft-d));
    vec2 lateral=q-uStick.zw*d;
    shade*=1.-.32*ends*exp(-dot(lateral,lateral)/(width*width));
  }
  return shade;
}
vec3 lacquer(vec3 p,vec3 n,vec3 eye,vec3 base,float pool){
  float facing=max(0.,dot(n,eye));
  float rim=pow(1.-min(facing,1.),4.);
  // Keep the underside in contact shadow. Bright louvres and the high
  // windows dominate the reflection even on the black.
  vec3 lit=base*(.009+1.15*smoothstep(-.89,.71,n.y)+.11*max(0.,dot(n,normalize(vec3(-.6,.6,.35)))));
#ifdef SNOOKER_LOW
  // One soft highlight keeps the black readable without tracing rays
  // against the other balls, the light panels or the windows.
  vec3 offset=n-normalize(eye+vec3(-.14,1.,.12));
  float gloss=max(abs(offset.x),.68*length(offset.yz));
  vec3 env=vec3(.006+.016*max(n.y,0.)+2.25*(1.-smoothstep(.055,.135,gloss)));
#else
  vec3 ray=reflect(-eye,n);
  vec3 env=vec3(.001,.0016,.0012)*max(0.,ray.y+.8);
  if(ray.y>0.){
    vec2 lamp=p.xz+ray.xz*(1.34-p.y)/ray.y;
    env+=vec3(.024,.024,.029)*smoothstep(0.,.55,ray.y);
    for(int i=-1;i<=1;i++){
      vec2 q=lamp-vec2(0.,float(i)*1.12);
      float shape=max(abs(q.x)-.348,abs(q.y)-.39);
      float blur=clamp(fwidth(shape)*.43,.026,.13);
      float strips=.77+.23*cos(46.*q.x)*(1.-smoothstep(.025,.11,blur));
      env+=vec3(3.1,3.,2.86)*strips*(1.-smoothstep(-blur,blur,shape));
      env+=vec3(.17,.17,.19)*exp(-dot(q,q)*4.);
    }
    float windows=cos(atan(ray.x,ray.z)*4.+.72);
    env+=vec3(.55,.65,.82)*smoothstep(.81,.95,windows)*exp(-116.*(ray.y-.28)*(ray.y-.28));
    env+=vec3(.4,.36,.33)*smoothstep(.84,.94,windows)*exp(-85.*(ray.y-.67)*(ray.y-.67));
  }
  float closest=2.;
  for(int i=0;i<22;i++){
    vec3 dp=uBalls[i]-p;
    float t=dot(dp,ray);
    if(t>0. && t<closest){
      vec3 off=dp-ray*t;
      float d=dot(off,off);
      if(d<.000689){
        env=.077*uPaint[i]*(.7-.58*off.y/.02625);
        closest=t;
      }
    }
  }
#endif
  float foot=smoothstep(-1.,.04,n.y);
  float ivory=smoothstep(.72,.85,min(base.r,min(base.g,base.b)));
  // Broad diffuse bounce on ivory, fading into the point of contact.
  vec3 bounce=mix(.044+.105*uCloth,.05+1.02*uCloth,ivory);
  bounce*=.48+.52*smoothstep(-1.,-.66,n.y);
  return pool*(lit*(.74+.26*foot)+base*bounce*(1.-foot)+env*(.54+rim*1.1)+rim*.012*foot);
}
#ifndef SNOOKER_LOW
// Both hearths face the table. Work in metres from the centre of the fuel bed.
uniform sampler2D uFire;
uniform bool uFlames;
uniform vec4 uFrames; // three flame indices and time in seconds
uniform float uFireLight;

vec3 fireFrame(float f, vec2 st){
  vec2 tile=vec2(mod(f,16.),15.-floor(f/16.));
  return texture(uFire,(tile+clamp(st,.007,.993))/16.).rgb;
}

// Intersect the eye ray with each burning pocket between the logs.
// Signed width lets the left pocket curl against the others.
vec3 flame(vec3 o,vec3 ray,float z,vec2 base,vec2 size,float frame){
  float travel=(z-o.z)/min(ray.z,-.001);
  vec2 st=(o.xy+ray.xy*travel-base)/size+vec2(.5,0.);
  vec2 edge=smoothstep(vec2(0.),vec2(.08,.11),min(st,1.-st));
  float f=floor(frame);
  vec3 c=mix(fireFrame(f,st),fireFrame(mod(f+1.,256.),st),fract(frame));
  c=max(c-.045,0.);
  return c*c*vec3(5.8,3.8,1.9)*edge.x*edge.y*step(0.,travel);
}

vec3 hearth(vec3 p,vec3 eye){
  vec3 o=vec3(p.x,p.y+.445,3.36-abs(p.z));
  vec3 ray=vec3(-eye.x,-eye.y,eye.z*sign(p.z));
  vec3 farFace=mix(vec3(-.51,-.30,-.15),vec3(.51,.56,.15),step(vec3(0.),ray));
  vec3 reach=abs(farFace-o)/max(abs(ray),vec3(.00001));
  vec3 back=o+ray*min(reach.x,min(reach.y,reach.z));
  vec2 brick=vec2(back.x+back.z,back.y)*vec2(4.,9.);
  brick.x+=.5*mod(floor(brick.y),2.);
  vec2 edges=abs(fract(brick)-.5);
  float mortar=smoothstep(.43,.5,max(edges.x,edges.y));
  float glow=exp(-5.*back.x*back.x-8.*abs(back.y));
  vec3 radiance=vec3(.006,.002,.001)+vec3(.44,.063,.008)*glow*
    (.62+.45*fibre(brick*7.)-.37*mortar)*uFireLight;
  if(!uFlames)return radiance;

  radiance+=flame(o,ray,-.074,vec2(.023,-.082),vec2(.62,.67),uFrames.x);
  radiance+=flame(o,ray, .022,vec2(-.19,-.106),vec2(-.47,.53),uFrames.y);
  radiance+=flame(o,ray, .084,vec2(.206,-.116),vec2(.50,.48),uFrames.z);

  // Sparks shed from different points on the grate and dim as they cool.
  for(int i=0;i<6;i++){
    float seed=float(i)*7.83;
    float phase=uFrames.w*(.51+.16*grain(vec2(seed,1.)))+seed;
    float age=fract(phase);
    vec2 birth=vec2(seed,floor(phase));
    float wind=grain(birth+3.)-.5;
    vec2 spark=vec2(.67*(grain(birth)-.5)+age*(wind*.13+.034*sin(seed+age*7.)),
                    -.04+age*(.42+.18*wind));
    vec2 offset=(o.xy-spark)*vec2(405.,155.);
    radiance+=vec3(3.2,.61,.038)*exp(-dot(offset,offset))*sin(age*3.14159);
  }
  return radiance;
}
#endif

bool shadeSurface(float id, vec3 p, vec3 n, vec3 eye, vec3 albedo, vec2 uv, out vec3 rgb){
  vec2 at=abs(p.xz);
  bool bed=id==2.;
  bool table=at.x<1.055&&at.y<1.95&&p.y>-.83;
  if(id==20.||id==21.){
#ifdef SURFACE_HDR
    if(pass==2)return false;
#endif
    discard;
  }
  // Cut away a near wall only when the eye passes behind its furniture.
  // A plane rotating with the camera slices through the hearth from above.
  vec2 nearSide=min(abs(cameraPosition.xz),p.xz*sign(cameraPosition.xz));
#ifdef SURFACE_HDR
  if(pass!=2)
#endif
  if(!table && p.y>-.84 && id!=13. && any(greaterThan(nearSide,vec2(2.28,2.93))))discard;
  float pool=max(.12,1.12-.54*pow(at.x/.95,2.)-.41*pow(at.y/1.82,4.));
  float aa=clamp(length(fwidth(p.xz))*.45,.00015,.018);
  float grit=grain(gl_FragCoord.xy);
  bool marked=uMark.z!=0.;
  bool aiming=marked && dot(uStick.zw,uStick.zw)>.5;
  vec3 gold=vec3(1.7,.91,.16);
  vec3 mint=vec3(.23,1.42,.95);
  if(marked && id==16. && uZone.x>.889 && distance(p.xz,uZone.xy)<.165){
    rgb=mint*(.38+.53*max(0.,n.y));
    return true;
  }
  if(marked && id==16. && distance(p.xz,uMark.zw)<.165){
    rgb=gold*(.38+.53*max(0.,n.y));
    return true;
  }
  if(id==9.){
    rgb=lacquer(p,n,eye,albedo,pool);
    if(aiming && length(p-n*.02625-vec3(uMark.x,.02625,uMark.y))<.004)
      rgb+=gold*.95*pow(1.-abs(dot(eye,n)),2.);
#ifdef SURFACE_HDR
    rgb+=albedo*indirectLight(p+n*.06,atlasUV)*.22;
#endif
    // The lip blocks more of the overhead light as the ball drops.
    float centreHeight=p.y-.02625*n.y;
    rgb*=mix(.006,1.,smoothstep(-.07,.022,centreHeight));
    return true;
  }
  if(bed||id==15.){
    float nap=wool(p,eye,bed);
    float edge=min(.889-at.x,1.7845-at.y);
    float ambient=bed?(.36+.64*smoothstep(-.004,.08,edge)):(.45+.49*max(n.y,0.)+.135*eye.y);
    vec3 tint=bed?uCloth:.925*uCloth+vec3(.007,.001,.02);
    if(bed){
      float hole=min(length(at-vec2(.924,1.8195))-.064,length(at-vec2(.941,0.))-.06);
      if(hole<0.)discard;
      ambient*=.43+.57*smoothstep(.0,.034,hole);
      float d=p.z-1.0475;
      float mark=min(abs(d),d>=0.?abs(length(vec2(p.x,d))-.292):1.);
      tint=mix(tint,vec3(.78,.89,.73),.64*stroke(mark,.0013,aa));
      float spot=min(min(abs(p.z+.89225),abs(p.z+1.4605)),abs(p.z));
      tint*=1.-.83*stroke(length(vec2(p.x,spot)),.004,aa);
      ambient*=occlusion(p,n);
    }
#ifdef SURFACE_HDR
    vec3 fill=indirectLight(p+n*.11,atlasUV);
    vec3 direct=fixtureLight(p,n,eye,vec3(1.),vec3(.002),.95);
    // Broad ceiling panels light the sloping cushion faces from above.
    if(!bed)direct+=.36*fixtureLight(p,vec3(0,1,0),eye,vec3(1.),vec3(.002),.95);
    rgb=tint*nap*ambient*(fill+.81*direct);
#else
    rgb=tint*nap*pool*ambient;
#endif
    if(bed&&uZone.z>0.){
      float d=distance(p.xz,uZone.xy);
      float rim=stroke(d-uZone.z,.0025,aa);
      if(marked)rim=max(rim,1.-smoothstep(.006-aa,.006+aa,d));
      vec3 tintZone=marked?mint:vec3(1.,.61,.12);
      rgb=mix(rgb,tintZone,.86*rim+.09*(1.-smoothstep(uZone.z-aa,uZone.z+aa,d)));
    }
    if(bed&&!uBackdrop&&uGuide>0.)rgb=guide(p.xz,rgb,aa);
    if(bed&&marked){
      float ring=aiming?stroke(distance(p.xz,uMark.xy)-.036,.003,aa):0.;
      float pocket=stroke(distance(p.xz,uMark.zw)-.092,.004,aa);
      rgb=mix(rgb,gold,max(ring,pocket));
    }
    return true;
  }
  if(id==8.){
    float pleat=.74+.25*cos(uv.x*301.593);
    float silk=pleat*(.68+.46*sin(uv.y*3.14159))*(.93+.14*grit);
    rgb=albedo*silk;
#ifdef SURFACE_HDR
    // The pleats diffuse the light of the enclosed fixture.
    vec3 power=vec3(0.);
    for(int i=0;i<LAMP_COUNT;i++){
      if(distance(p,lamps[i])<.22)power+=fixtureColor[i].rgb;
    }
    rgb*=lampColor*power/vec3(.48,.237,.088);
#endif
    return true;
  }
#ifdef SNOOKER_LOW
  // One diffuse light per surface. Skip the procedural finishes, glossy
  // room lighting, flame atlas, sparks and volumetric lamp halos.
  if(id==22.)rgb=vec3(.0015,.0011,.001)+uCloth*.114*smoothstep(-.008,0.,p.y);
  else if(table||id==13.){
    float light=max(pool,.56)*(.16+.76*max(n.y,0.));
    if(id==7.){
      vec2 grainDir=at.x-.889>at.y-1.7845?p.zx:p.xz;
      light*=.82+.36*texture(uBaize,grainDir*vec2(.065,1.3)).r;
    }
    if(id==16.)light*=.32+.68*smoothstep(-.05,.044,p.y);
    if(id==23.||id==3.)light*=1.38;
    if(p.y<-.05)light*=.24;
    rgb=albedo*(vec3(.025,.024,.03)+vec3(1.,.94,.83)*light);
  }else{
    vec3 loc=vec3(at.x,p.y,at.y);
    vec3 delta=(at.y-at.x>.5?vec3(1.55,.52,3.55):vec3(2.88,.52,1.98))-loc;
    float power=.31/(.064+dot(delta,delta));
    float facing=max(0.,dot(normalize(delta),n*vec3(sign(p.x),1.,sign(p.z))));
    float shade=.42+.4*smoothstep(.02,.46,min(2.33-at.x,2.95-at.y));
    vec3 light=vec3(.045,.033,.031)+vec3(1.,.532,.224)*power*(.16+.84*facing);
    if(id==10.){
      vec2 cell=abs(fract(vec2(p.x+p.z,p.x-p.z)*4.)-.5);
      float motif=stroke(cell.x+cell.y-.45,.027,.02);
      light*=.63+.27*motif+.32*grit;
    }
    rgb=albedo*light*shade;
    if(id==11.)rgb=vec3(.006,.002,.001)+vec3(.115,.021,.003)*max(0.,1.-3.*p.x*p.x-2.*abs(p.y+.58));
  }
  return true;
#else
  if(id==11.){
    rgb=hearth(p,eye);
#ifdef SURFACE_HDR
    rgb*=.52;
#endif
    return true;
  }
  if(id==14.){
    vec2 bark=uv*vec2(34.,17.);
    float charred=fibre(bark)+.45*fibre(bark*3.3);
    float cracks=smoothstep(.99,1.32,charred)*uFireLight;
    rgb=vec3(.011,.005,.003)*charred+vec3(1.66,.196,.011)*(cracks+.18*pow(max(0.,n.y),5.))*(.24+.76*max(n.y,0.));
    return true;
  }
  if(id==22.){
    // A felt lip, with glimpses of crossed net cords down in the shadow.
    float depth=max(0.,-p.y);
    vec2 weave=uv.x*14.+vec2(1.,-1.)*depth*34.;
    vec2 d=abs(fract(weave)-.5);
    float cord=stroke(min(d.x,d.y),.074,clamp(fwidth(weave.x)+depth,.025,.42));
    float open=smoothstep(.006,.013,depth)*(1.-smoothstep(.01,.048,depth));
    rgb=vec3(.0015,.0011,.001)+uCloth*.114*(1.-smoothstep(.0,.008,depth));
    rgb+=vec3(.065,.044,.026)*open*(.14+.43*cord);
    return true;
  }
  if(id==16.||id==23.){
    float rough=.44;
    if(id==16.){
      // Recessed stitching follows the rolled edge and fades at distance.
      float dv=clamp(fwidth(uv.y)*.55,.001,.12);
      float along=uv.x*(at.y<1.?34.:46.);
      float thread=stroke(fract(along)-.5,.32,.11)*(1.-smoothstep(.34,.95,fwidth(along)));
      albedo*=.91+.18*fibre(uv*vec2(111.,53.))+.16*(texture(uBaize,uv*vec2(2.,1.)).r-.5);
      albedo*=1.-.4*stroke(uv.y-.477,.012,dv)-.2*stroke(uv.y-.33,.006,dv);
      albedo+=vec3(.51,.32,.16)*thread*stroke(uv.y-.477,.006,dv);
      albedo*=.3+.7*smoothstep(-.05,.044,p.y);
    }else{
      vec2 grainDir=at.x-.889>at.y-1.7845?p.zx:p.xz;
      vec2 centre=at.y<1.?vec2(.941,0.):vec2(.924,1.8195);
      float contact=smoothstep(.0,.046,distance(centre,at)-(at.y<1.?.076:.117));
      albedo*=(.73+.22*fibre(grainDir*vec2(40.,480.))+.18*sin(67.*(p.x+p.z)))*(.66+.62*contact);
      rough=.31;
    }
#ifdef SURFACE_HDR
    rgb=albedo*indirectLight(p+n*.06,atlasUV)+fixtureLight(p,n,eye,albedo,vec3(.044),rough);
    if(id==23.)rgb+=albedo*(.15+.53*pow(1.-abs(n.y),3.));
    return true;
#else
    if(id==23.)albedo*=1.24+.32*pow(1.-abs(n.y),3.);
#endif
  }
#ifdef SURFACE_HDR
  // Leave the room and rails to the engine's lightmap, probes and fixtures.
  if(id!=12. && id!=13.)return false;
#endif
  vec2 q=abs(n.y)>.65?p.xz:(abs(n.z)>.65?p.xy:p.zy);
  if(id==13.){
    float grainLine=sin(uv.x*91.+.38*sin(uv.y*15.));
    albedo*=(.95+.12*grit-.52*pow(abs(grainLine),19.))*(.67+.55*max(n.y,0.));
  }
  if(id==7.){
    if(abs(n.y)>.65&&at.x>.84&&at.y<1.82)q=q.yx;
    float w=fibre(q*vec2(3.,68.))+.4*fibre(q*vec2(21.,375.));
    albedo*=.57+.56*w+.13*sin(q.y*660.+w*8.);
  }
  if(id==17.||id==19.)albedo*=.87+.28*grit;
  if(id==10.){
    vec2 cell=fract(vec2(p.x+p.z,p.x-p.z)*4.)-.5;
    float motif=stroke(length(cell),.069,.02)+stroke(abs(cell.x)+abs(cell.y)-.45,.025,.02);
    float edge=max(at.x-2.27,at.y-3.);
    albedo*=.76+.3*grit+.22*motif;
    albedo+=vec3(.22,.123,.032)*(stroke(edge,.014,.006)+stroke(edge+.11,.012,.005)+motif*stroke(edge+.056,.043,.005));
  }
  if(id==12.){
    float y=uv.y;
    albedo=mix(vec3(.78,.37,.11),vec3(.03,.13,.18),y);
    for(int i=0;i<5;i++){
      float k=float(i);
      if(y<fibre(vec2(uv.x*5.,k*2.))*.3+.4-k*.105+.08*fibre(vec2(uv.x*33.,k)))
        albedo=vec3(.11,.15,.13)*(.86-k*.18);
    }
  }
#ifdef SURFACE_HDR
  rgb=albedo*indirectLight(p+n*.06,atlasUV)+fixtureLight(p,n,eye,albedo,vec3(.035),.5);
  return true;
#else
  vec3 ray=reflect(-eye,n);
  vec3 light=vec3(.018,.021,.029);
  float shine=0.;
  if(table||id==13.){
    light+=vec3(1.,.94,.83)*max(pool,.56)*(.135+.76*max(n.y,0.));
    shine=.35*pow(max(0.,dot(ray,normalize(vec3(-p.x,1.6,-p.z)))),26.);
    shine+=.24*pow(1.-abs(dot(n,eye)),4.);
    if(p.y<-.05)light*=.24;
  }else{
    float spill=exp(-2.*length(max(at-vec2(.98,1.8),0.)));
    light+=vec3(.42,.28,.16)*spill*smoothstep(-.05,.34,max(at.x-.97,at.y-1.83));
  }
  for(int i=0;i<3;i++){
    vec3 source=i==0?vec3(1.55,.52,3.55):i==1?vec3(2.88,.52,1.98):vec3(0.,-.17,3.06);
    vec3 delta=source-vec3(at.x,p.y,at.y);
    float d2=dot(delta,delta);
    delta.xz*=sign(p.xz);
    vec3 l=normalize(delta);
    float power=(i==2?.40*uFireLight:.31)/(.064+d2);
    vec3 warmth=i==2?vec3(1.,.32,.068):vec3(1.,.532,.224);
    light+=warmth*power*(.16+.84*max(dot(l,n),0.));
    shine+=power*pow(max(0.,dot(l,ray)),22.);
  }
  if(id==3.)albedo*=.56+1.45*abs(ray.y)+.29*sin(ray.x*15.);
  rgb=albedo*light+vec3(1.,.75,.41)*shine*(id==3.?1.:id==7.?.32:(id==16.||id==17.||id==19.)?.16:.015);
  if(!table&&id!=13.){
    float floorShade=smoothstep(.02,.46,min(2.33-at.x,2.95-at.y));
    rgb*=.42+.4*floorShade;
    if(id==10.)rgb*=.24+.7*floorShade;
    for(int i=0;i<2;i++){
      vec3 center=i==0?vec3(1.55,.52,3.55):vec3(2.88,.52,1.98);
      center.xz*=sign(p.xz);
      vec3 a=center-cameraPosition;
      float d=length(cross(a,eye));
      if(dot(a,-eye)<distance(p,cameraPosition)+.18)
        rgb+=vec3(1.,.51,.145)*(.25*exp(-6.*d)+.055*exp(-2.6*d));
    }
  }
  return true;
#endif
#endif
}
