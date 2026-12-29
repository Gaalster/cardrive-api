import React from 'react';
import {View, Text, Image, ScrollView, TouchableOpacity, StyleSheet} from 'react-native';
import {C} from './game';

// Small native line icons: no font download or extra native dependency.
export function LineIcon({name, color = C.text, size = 24}) {
  const line = (x,y,w,h,rotation=0,radius=0) => <View key={`${x}-${y}-${w}-${h}`} style={{position:'absolute',left:x,top:y,width:w,height:h,borderWidth:1.6,borderColor:color,borderRadius:radius,transform:[{rotate:`${rotation}deg`}]}} />;
  const shapes = {
    home: [line(5,10,14,11,0,1),line(4,4,10,2,-40),line(11,4,10,2,40),line(10,15,4,6)],
    scan: [line(2,6,20,15,0,3),line(8,3,8,3,0,1),line(8,10,8,8,0,8)],
    garage: [line(2,10,20,9,0,3),line(5,4,14,7,0,3),line(5,18,3,4,0,1),line(16,18,3,4,0,1)],
    challenge: [line(6,2,12,13,0,5),line(2,4,4,7,0,3),line(18,4,4,7,0,3),line(11,15,2,6),line(6,21,12,1)],
    shop: [line(3,8,18,14,0,2),line(8,2,8,9,0,5)],
    account: [line(8,2,8,8,0,8),line(3,13,18,10,0,8)],
    social: [line(8,2,8,8,0,8),line(5,13,14,10,0,6),line(0,10,4,9,0,3),line(20,10,4,9,0,3)],
    check: [line(3,13,8,2,45),line(8,10,15,2,-45)],
  };
  return <View accessible={false} style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}><View style={{width:24,height:24,transform:[{scale:size/24}]}}>{shapes[name] || shapes.scan}</View></View>;
}

import showroom from './showroom';
import {totalScore} from './game';
import {Platform} from 'react-native';

const row={flexDirection:'row',alignItems:'center'};
const title={color:C.text,fontFamily:Platform.OS==='ios'?'Georgia':'serif',fontStyle:'italic',textAlign:'center'};
const gold={color:C.accent,fontWeight:'700'};
export function Foil({rarity}) {
  if(rarity.stars<3)return null;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill,{overflow:'hidden'}]}>
    {['#66dcff','#c590fa','#ffe396','#fff','#80ffd9'].map((color,i)=>
      <View key={color} style={{position:'absolute',height:'230%',width:5+i,top:'-65%',left:(16+i*5)+'%',transform:[{rotate:'36deg'}],backgroundColor:color,opacity:0.035*rarity.stars}}/>)}
  </View>;
}
export function HomeScreen({player,entitlements,onScan,onAccount,onGarage,onFeature,onChallenge,onShop}){
 const garage=[...player.garage].sort((a,b)=>b.scannedAt-a.scannedAt);
 const hero=garage.find(c=>c.id===player.featuredId && c.imageUri);
 const score=totalScore(player), level=Math.floor(score/1000)+1;
 const {remaining=0,isPremium,freeRemaining=0,credits=0}=entitlements;
 return <ScrollView style={{flex:1}} contentContainerStyle={{paddingBottom:26}}>
   <TouchableOpacity onPress={onChallenge} accessibilityRole="button" style={[row,{paddingHorizontal:18,paddingVertical:12,gap:12}]}>
     <Text style={{...title,color:C.accent,fontSize:23,width:44,lineHeight:42,borderRadius:22,borderWidth:1,borderColor:C.accent}}>{player.name.slice(0,1).toUpperCase()}</Text>
     <View style={{flex:1,gap:8}}>
       <View style={row}><Text numberOfLines={1} style={{color:C.text,flex:1,fontWeight:'700'}}>{player.name} · Niveau {level}</Text><Text style={{color:C.muted,fontSize:12}}>{score} / {level*1000} XP</Text></View>
       <View style={{height:7,borderRadius:6,backgroundColor:C.border}}><View style={{height:7,borderRadius:6,backgroundColor:C.accent,width:(score%1000)/10+'%'}}/></View>
     </View>
   </TouchableOpacity>
   <Image source={hero?{uri:hero.imageUri}:showroom} style={{width:'100%',aspectRatio:1.78}}/>
   <Text style={[title,{fontSize:29,marginTop:10,paddingHorizontal:12}]}>{hero?hero.make+' '+hero.model:'Porsche 911 GT3'}</Text>
   {hero&&<TouchableOpacity onPress={()=>onFeature(null)} style={{padding:10}}><Text style={[gold,{textAlign:'center'}]}>Revenir au showroom</Text></TouchableOpacity>}
   <View style={{height:1,backgroundColor:'#836839',marginHorizontal:'25%',marginTop:10}}/>
   <TouchableOpacity onPress={onAccount} style={{padding:14}}>
     <Text style={{color:C.text,textAlign:'center',fontSize:16}}>{isPremium?'Scans illimités':freeRemaining+'/5 scans gratuits'+(credits?'  ·  +'+credits+' en réserve':'')}</Text>
   </TouchableOpacity>
   <TouchableOpacity accessibilityRole="button" onPress={isPremium||remaining>0?onScan:onShop} style={[row,{backgroundColor:C.accent,borderRadius:40,borderColor:'#fff2bf',borderWidth:1,marginHorizontal:18,minHeight:54,justifyContent:'center',gap:12}]}>
     <LineIcon name="scan" color={C.bg}/><Text style={{color:C.bg,fontSize:18,fontWeight:'800'}}>{isPremium||remaining>0?'Scanner une voiture':'Voir mes scans'}</Text>
   </TouchableOpacity>
   <TouchableOpacity onPress={onGarage} style={[row,{padding:16,gap:14}]}>
     <View style={rule}/><Text style={[title,{fontSize:23}]}>Mon garage ›</Text><View style={rule}/>
   </TouchableOpacity>
   {garage.length?<ScrollView horizontal contentContainerStyle={{paddingHorizontal:14,gap:9}}>
    {garage.map(car=><TouchableOpacity key={car.id} accessibilityRole="button" onPress={()=>car.imageUri?onFeature(car.id):onGarage()} style={{width:114,borderWidth:2,borderRadius:12,borderColor:car.rarity.color,padding:3,backgroundColor:C.card,overflow:'hidden'}}>
      <Text style={{textAlign:'center',color:car.rarity.color,letterSpacing:2,marginVertical:4}}>{'★'.repeat(car.rarity.stars)}</Text>
      {car.imageUri?<Image source={{uri:car.imageUri}} style={{height:83,borderRadius:6}}/>:<View style={{height:83,alignItems:'center',justifyContent:'center'}}><LineIcon name="garage" color={C.accent}/></View>}
      <Foil rarity={car.rarity}/>
      <Text numberOfLines={2} style={{color:C.text,fontWeight:'800',fontStyle:'italic',textAlign:'center',fontSize:12,marginVertical:7}}>{car.make} {car.model}</Text>
    </TouchableOpacity>)}
   </ScrollView>:null}
   <Text style={{textAlign:'center',color:C.muted,padding:16}}>{garage.some(c=>c.imageUri)?'Touche une photo pour la mettre à l’honneur.':garage.length?'Tes cartes sont dans le garage.':'Scanne ta première voiture pour créer ta collection.'}</Text>
   <View style={[row,{justifyContent:'space-evenly'}]}>{[['challenge','Défis',onChallenge],['shop','Boutique',onShop]].map(([icon,label,action])=><TouchableOpacity key={icon} onPress={action} style={[row,{gap:8,padding:12}]}><LineIcon name={icon} color={C.accent}/><Text style={gold}>{label}</Text></TouchableOpacity>)}</View>
 </ScrollView>;
}
const rule={flex:1,height:1,backgroundColor:'#806638'};
