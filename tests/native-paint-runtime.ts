import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

/** Instrument the Cocos boundary: changed properties invalidate data, while a
 * forced Label update invalidates it even when the glyphs have not changed. */
export function runtime(profile?:unknown,manifest:unknown={frames:{},sheets:{}},effectNames=['for2d/builtin-sprite'],resourceTransport?:any){
 const stats={rasters:0,rects:0,frames:0,sizes:0,offsets:0,scaleWrites:0,meshAllocations:0,shadowTessellations:0,materials:0,materialInitializations:0,materialDestructions:0,materialWrites:0,frameRebindings:0,meshReleases:0,postOpacityWrites:0};
 const gfx={BlendFactor:{ZERO:0,ONE:1,SRC_ALPHA:2,DST_ALPHA:3,ONE_MINUS_SRC_ALPHA:4}};
 const alphaTarget={blend:true,blendSrc:gfx.BlendFactor.SRC_ALPHA,blendDst:gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,blendSrcAlpha:gfx.BlendFactor.ONE,blendDstAlpha:gfx.BlendFactor.ONE_MINUS_SRC_ALPHA};
 const builtinMaterial={isValid:true,passes:[{blendState:{targets:[{...alphaTarget}]}}]};
 // Cocos 3.8.8 registers the published path-qualified effect name. Legacy
 // `builtin-sprite` only warns in EffectAsset.get; it is not an alias.
 const effects=new Map(effectNames.map(name=>[name,{name}]));
 class Material{
  isValid=true;info:any;effectAsset:{name:string}|null=null;passes:any[]=[];
  constructor(){stats.materials++;}
  initialize(info:any){stats.materialInitializations++;this.info=info;this.effectAsset=info.effectAsset||effects.get(info.effectName)||null;this.passes=this.effectAsset?[{blendState:{targets:[{...alphaTarget,...info.states?.blendState?.targets?.[0]}]}}]:[];}
  destroy(){if(this.isValid){stats.materialDestructions++;this.isValid=false;}return true;}
 }
 class Color{static WHITE=new Color(255,255,255,255);constructor(public r=0,public g=0,public b=0,public a=255){}set(r:number,g:number,b:number,a:number){Object.assign(this,{r,g,b,a});}fromHEX(s:string){let h=s.replace('#','');if(h.length===3)h=h.split('').map(v=>v+v).join('');this.set(parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),255);}}
 class Rect{constructor(public x=0,public y=0,public width=0,public height=0){stats.rects++;}}
 class Size{constructor(public width=0,public height=0){stats.sizes++;}}
 class Vec2{constructor(public x=0,public y=0){stats.offsets++;}}
 class UITransform{width=0;height=0;setAnchorPoint(){}setContentSize(w:number,h:number){this.width=w;this.height=h;}}
 class UIOpacity{opacity=255;}
 class SpriteFrame{isValid=true;texture:any;rect=new Rect();originalSize=new Size();offset=new Vec2();constructor(){stats.frames++;}destroy(){this.isValid=false;}}
 class Node{
  isValid=true;active=true;angle=0;layer=0;parent:any;children:Node[]=[];components=new Map<any,any>();
  worldMatrix={m00:1,m04:0,m12:0,m01:0,m05:1,m13:0,m02:0,m06:0,m14:0};
  constructor(public name=''){}
  addChild(n:Node){this.children.push(n);n.parent=this;}
  addComponent(C:any){const c=new C();c.node=this;this.components.set(C,c);return c;}
  getComponent(C:any){return this.components.get(C);}
  setPosition(){}setSiblingIndex(index:number){if(!this.parent)return;const siblings=this.parent.children,old=siblings.indexOf(this);if(old!==index){siblings.splice(old,1);siblings.splice(index,0,this);}}setScale(){stats.scaleWrites++;}destroy(){this.isValid=false;}
 }
 class Sprite{
  static SizeMode={CUSTOM:1};static Type={SIMPLE:0};node!:Node;sizeMode=0;renderData:any;_assembler:any;
  private _spriteFrame:any=null;private _customMaterial:Material|null=null;
  private fillColorType=0;
  setFillColorType(value:number){this.fillColorType=value;}
  getFillColorType(){return this.fillColorType;}
  get useVertexOpacity(){return this.fillColorType===1;}
  set _useVertexOpacity(value:boolean){if(value)this.fillColorType=1;}
  get spriteFrame(){return this._spriteFrame;}
  set spriteFrame(value:any){if(value===this._spriteFrame)return;this._spriteFrame=value;stats.frameRebindings++;if(this.renderData)this.renderData.textureDirty=true;}
  get customMaterial(){return this._customMaterial;}
  set customMaterial(value:Material|null){if(value===this._customMaterial)return;this._customMaterial=value;stats.materialWrites++;if(this.renderData)this.renderData.passDirty=true;}
  getRenderMaterial(){return this.customMaterial||builtinMaterial;}
  requestRenderData(){stats.meshAllocations++;const r:any={dataLength:0,floatStride:9,data:[],textureDirty:true,passDirty:true,chunk:{vertexOffset:0,meshBuffer:{iData:new Uint16Array(32768),indexOffset:0},setIndexBuffer(v:any){this.indices=v;}},resize(vertices:number){this.data=Array.from({length:vertices},()=>({x:0,y:0}));this.chunk.vb=new Float32Array(vertices*9);},updateRenderData(comp:Sprite,frame:SpriteFrame){if(this.passDirty){this.material=comp.getRenderMaterial();this.passDirty=false;}if(this.textureDirty){this.texture=frame.texture;this.textureDirty=false;}}};this.renderData=r;return r;}
  destroyRenderData(){if(this.renderData)stats.meshReleases++;this.renderData=null;}markForUpdateRenderData(){this._assembler.updateRenderData(this);}set _renderData(r:any){this.renderData=r;}
 }
 class Label{
  static HorizontalAlign={CENTER:1};static VerticalAlign={CENTER:1};static Overflow={NONE:0};dirty=true;node!:Node;
  constructor(){return new Proxy(this,{set(o:any,k,v){if(k!=='dirty'&&k!=='node'&&JSON.stringify(o[k])!==JSON.stringify(v))o.dirty=true;o[k]=v;return true;}});}
  updateRenderData(force=false){if(force||this.dirty){stats.rasters++;this.dirty=false;}}
 }
 class LabelOutline{enabled=false;color:any;width=0;}
 /** Match Cocos 3.8.8 Batcher2D._handleUIRenderer: the dirty-opacity pass runs
  * after the custom assembler, and overwrites COLOR but leaves VERTEX untouched. */
 function renderOpacityPass(root:Node,finalOpacity=1,dirty=true){
  for(const node of root.children){
   if(!node.active)continue;const sprite=node.getComponent(Sprite),r=sprite?.renderData;
   if(r){sprite._assembler?.fillBuffers(sprite);if(dirty&&sprite.getFillColorType()===0){for(let i=8;i<r.chunk.vb.length;i+=r.floatStride){r.chunk.vb[i]=finalOpacity;stats.postOpacityWrites++;}}}
   renderOpacityPass(node,finalOpacity,dirty);
  }
 }
 const cc={Node,Layers:{Enum:{UI_2D:1}},UITransform,Sprite,SpriteFrame,Material,gfx,Texture2D:class {static WrapMode={CLAMP_TO_EDGE:0};},BitmapFont:class {},resources:resourceTransport,Rect,Size,Vec2,Color,UIOpacity,Graphics:class {clear(){}close(){}stroke(){}moveTo(){}lineTo(){}ellipse(){stats.shadowTessellations++;}fill(){}},Label,LabelOutline};
 function load(name:string,modules:Record<string,unknown>){const module={exports:{} as any};const code=ts.transpileModule(fs.readFileSync(`assets/scripts/formal/${name}.ts`,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;vm.runInNewContext(code,{module,exports:module.exports,__YILU_TEXTURE_PROFILE__:profile,require:(key:string)=>modules[key]});return module.exports;}
 const {GroundMesh,createAdditiveAtlasMaterial}=load('GroundMesh',{cc});
 const textureProfile=load('TextureProfile',{});
 const resourcePlan=load('ResourcePlan',{'./TextureProfile':textureProfile,'./manifest':{MANIFEST:manifest}});
 const {NativePaint}=load('NativePaint',{cc,'./ResourcePlan':resourcePlan,'./TextureProfile':textureProfile,'./GroundMesh':{GroundMesh,createAdditiveAtlasMaterial},'./manifest':{MANIFEST:manifest}});
 return {cc,stats,Node,Sprite,Label,LabelOutline,NativePaint,GroundMesh,Material,gfx,createAdditiveAtlasMaterial,renderOpacityPass};
}

