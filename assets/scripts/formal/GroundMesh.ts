import {Node,Sprite,SpriteFrame,Texture2D,Rect,Size,Material,gfx} from 'cc';
export type MeshQuad={x0:number;x1:number;x2:number;x3:number;y0:number;y1:number;u0:number;u1:number;u2:number;u3:number;v0:number;v1:number;topRightY?:number;bottomRightY?:number;red?:number;green?:number;blue?:number;alpha?:number;alpha0?:number;alpha1?:number;alpha2?:number;alpha3?:number};
const EMPTY_QUAD:MeshQuad={x0:0,x1:0,x2:0,x3:0,y0:0,y1:0,u0:0,u1:0,u2:0,u3:0,v0:0,v1:0};
/** Pinned Cocos 3.8.8 adapter. RenderEntityFillColorType is not exported from cc:
 * engine render-entity.ts defines COLOR=0, VERTEX=1. Its batcher overwrites all
 * COLOR alpha after fillBuffers when an ancestor's opacity becomes dirty. */
function useVertexAlpha(sprite:Sprite){
 const s=sprite as any;
 if(typeof s.setFillColorType==='function')s.setFillColorType(1);
 else if('_useVertexOpacity' in s)s._useVertexOpacity=true; // 3.8 compatibility accessor calls the engine setter.
 else throw Error('render_resource:vertex_alpha_api_unavailable:Cocos3.8.8');
 if(typeof s.getFillColorType==='function'?s.getFillColorType()!==1:s.useVertexOpacity!==true)
  throw Error('render_resource:vertex_alpha_mode_rejected:Cocos3.8.8');
}
/** Cocos 3.8.8 sprite shader, with RGB emission and normal coverage alpha.
 * The owning painter shares this immutable material between all its glow meshes. */
export function createAdditiveAtlasMaterial():Material {
 const material=new Material();
 // Published 3.8.8 effects use a path-qualified registry name; the legacy
 // `builtin-sprite` lookup only warns and leaves a zero-pass invisible material.
 const effectName='for2d/builtin-sprite';
 material.initialize({effectName,defines:{USE_TEXTURE:true},states:{blendState:{targets:[{
  blend:true,blendSrc:gfx.BlendFactor.SRC_ALPHA,blendDst:gfx.BlendFactor.ONE,
  blendSrcAlpha:gfx.BlendFactor.ONE,blendDstAlpha:gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,
 }]}}});
 if(!material.effectAsset||!material.passes.length){material.destroy();throw Error('render_resource:additive_effect_unavailable:'+effectName);}
 return material;
}
/** Native UI textured mesh, following Cocos 3.8.8 Simple sprite assembler.
 * One retained mesh per texture instead of hundreds of mutable SpriteFrames. */
export class GroundMesh {
 private assembler:any;private sprite:Sprite;private frame:SpriteFrame;private textureRect=new Rect();private textureSize=new Size();private quads:MeshQuad[]=[];private capacity=0;private compact=false;
 constructor(node:Node,material?:Material){this.sprite=node.addComponent(Sprite);useVertexAlpha(this.sprite);this.sprite.sizeMode=Sprite.SizeMode.CUSTOM;if(material)this.sprite.customMaterial=material;this.frame=new SpriteFrame();const self=this;
 const assembler:any={
 createData(s:any){const r=s.requestRenderData();r.dataLength=self.capacity*4;r.resize(self.capacity*4,self.capacity*6);const idx=new Uint16Array(self.capacity*6);for(let i=0;i<self.capacity;i++)idx.set([i*4,i*4+1,i*4+2,i*4+1,i*4+3,i*4+2],i*6);r.chunk.setIndexBuffer(idx);return r;},
 updateRenderData(s:any){const r=s.renderData;if(!r||!s.spriteFrame)return;const vb=r.chunk.vb,stride=r.floatStride;const visible=self.compact?self.quads.length:self.capacity;for(let i=0;i<visible;i++){const q=self.quads[i]||EMPTY_QUAD;for(let j=0;j<4;j++){const n=i*4+j,d=r.data[n],o=n*stride;d.x=j===0?q.x0:j===1?q.x1:j===2?q.x2:q.x3;d.y=j===0?q.y0:j===1?(q.topRightY??q.y0):j===2?q.y1:(q.bottomRightY??q.y1);vb[o+3]=j===0?q.u0:j===1?q.u1:j===2?q.u2:q.u3;vb[o+4]=j<2?q.v0:q.v1;vb[o+5]=q.red??1;vb[o+6]=q.green??1;vb[o+7]=q.blue??1;vb[o+8]=(j===0?q.alpha0:j===1?q.alpha1:j===2?q.alpha2:q.alpha3)??q.alpha??1;}}r.vertDirty=true;r.updateRenderData(s,s.spriteFrame);},
 fillBuffers(s:any){const r=s.renderData;if(!r)return;const chunk=r.chunk,vb=chunk.vb,m=s.node.worldMatrix,stride=r.floatStride;const visible=self.compact?self.quads.length:self.capacity;for(let i=0;i<visible*4;i++){const d=r.data[i],o=i*stride;vb[o]=m.m00*d.x+m.m04*d.y+m.m12;vb[o+1]=m.m01*d.x+m.m05*d.y+m.m13;vb[o+2]=m.m02*d.x+m.m06*d.y+m.m14;}const mb=chunk.meshBuffer,ib=mb.iData,offset=mb.indexOffset,v=chunk.vertexOffset;for(let i=0;i<visible;i++){const j=v+i*4,o=offset+i*6;ib[o]=j;ib[o+1]=j+1;ib[o+2]=j+2;ib[o+3]=j+1;ib[o+4]=j+3;ib[o+5]=j+2;}mb.indexOffset+=visible*6;r.vertDirty=false;},
 updateColor(){}
 };this.assembler=assembler;(this.sprite as any)._assembler=assembler;
 }
 draw(texture:Texture2D,quads:MeshQuad[],compact=false){this.compact=compact;const s=this.sprite as any;if(this.frame.texture!==texture){this.frame.texture=texture;this.textureRect.width=this.textureSize.width=texture.width;this.textureRect.height=this.textureSize.height=texture.height;this.frame.rect=this.textureRect;this.frame.originalSize=this.textureSize;this.frame.packable=false;s.spriteFrame=null;s.spriteFrame=this.frame;}
 // Retain the high-water capacity: perspective/tile seams can alternate around a
 // 128-quad boundary every frame. Unused vertices are collapsed by EMPTY_QUAD.
 this.quads=quads;const required=compact?2**Math.ceil(Math.log2(Math.max(1,quads.length))):Math.ceil(quads.length/128)*128;const capacity=Math.max(this.capacity,required);// Sprite.onEnable resets its assembler after menus/transitions. Reinstall our mesh before allocating data.
 if(this.capacity!==capacity||s._assembler!==this.assembler||!s.renderData){this.capacity=capacity;s.destroyRenderData();s._assembler=this.assembler;s._renderData=this.assembler.createData(s);}s.markForUpdateRenderData();}
 destroy(){this.sprite.spriteFrame=null;this.sprite.destroyRenderData();this.quads=[];this.frame.destroy();}
}
