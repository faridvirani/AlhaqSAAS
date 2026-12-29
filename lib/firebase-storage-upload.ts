"use client";

import {deleteObject,ref,uploadBytes} from 'firebase/storage';
import {auth,storage} from '@/lib/firebase';

const ANDROID_DESKTOP_UPLOAD_BYTES = 200 * 1024;
const IPHONE_UPLOAD_BYTES = 400 * 1024;

function maxUploadBytes() {
 const userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
 return /iPhone|iPad|iPod/i.test(userAgent)
  ? IPHONE_UPLOAD_BYTES
  : ANDROID_DESKTOP_UPLOAD_BYTES;
}

export async function compressHrPhoto(file:File){
 if(!file.type.startsWith('image/')) throw new Error('Please select an image file.');
 if(file.size>50*1024*1024) throw new Error('The selected photo is larger than 50 MB.');

 let source: Blob = file;
 if (/image\/hei(c|f)/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
  const { default: heic2any } = await import('heic2any');
  const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
  source = Array.isArray(converted) ? converted[0] : converted;
 }

 let bitmap:ImageBitmap|HTMLImageElement;
 let fallbackUrl = '';
 try{
  bitmap=await createImageBitmap(source);
 }catch{
  // Safari may not expose HEIC/HEIF through createImageBitmap, while its
  // regular image element can still decode the selected photo.
  fallbackUrl = URL.createObjectURL(source);
  try {
   bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unsupported image format'));
    image.src = fallbackUrl;
   });
  } catch {
   URL.revokeObjectURL(fallbackUrl);
   throw new Error('This iPhone image format is not supported. Please choose Most Compatible in Settings > Camera > Formats, or use JPG.');
  }
 }
 const maximum=1600;
 let scale=Math.min(1,maximum/Math.max(bitmap.width,bitmap.height));
 let quality=.9;
 const canvas=document.createElement('canvas');
 try{
  for(let attempt=0;attempt<32;attempt+=1){
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const context=canvas.getContext('2d');
   if(!context) throw new Error('This browser could not prepare the photo.');
   context.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',quality));
   if(!blob) throw new Error('This browser could not compress the photo.');
   if(blob.size<=maxUploadBytes()) return blob;

  if(quality>.42){
    quality=Math.max(.42,quality-.07);
   }else{
    const sizeRatio=Math.sqrt(maxUploadBytes()/blob.size)*.92;
    scale*=Math.max(.55,Math.min(.82,sizeRatio));
    quality=.72;
   }
  }
 }finally{
  if (bitmap instanceof ImageBitmap) bitmap.close();
  if (fallbackUrl) URL.revokeObjectURL(fallbackUrl);
 }
 throw new Error(`The photo could not be reduced below ${Math.round(maxUploadBytes() / 1024)} KB. Please choose another image.`);
}

export async function uploadHrPhotoToFirebase({file,fileName,folder='hr-photos'}:{file:Blob;fileName:string;folder?:'hr-photos'|'hr-documents'|'admission-photos'|'admission-documents'}){
 if(!storage) throw new Error('Firebase Storage is not configured.');
 if(!auth?.currentUser) throw new Error('You must be signed in before uploading a file.');
 if(file.size>maxUploadBytes()) throw new Error(`The compressed photo is larger than ${Math.round(maxUploadBytes() / 1024)} KB.`);
 const now=new Date();
 const year=String(now.getFullYear());
 const month=String(now.getMonth()+1).padStart(2,'0');
 const storageRef=ref(storage,`${folder}/${year}/${month}/${fileName}.webp`);
 const result=await uploadBytes(storageRef,file,{
  contentType:'image/webp',
  customMetadata:{source:'REC registration',uploaderUid:auth.currentUser.uid},
 });
 return {
  path:result.ref.fullPath,
  size:file.size,
 };
}

export async function deleteFirebaseUpload(url:string){
 if(!storage||!url)return;
 try{
  await deleteObject(ref(storage,url));
 }catch(error){
  const code=typeof error==='object'&&error&&'code' in error?String(error.code):'';
  if(code!=='storage/object-not-found')throw error;
 }
}
