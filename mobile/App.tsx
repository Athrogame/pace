import { StatusBar } from 'expo-status-bar';
import React, {useEffect, useState} from 'react';
import {Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {Block, CheckIn, Mode, formatDuration, markDone, previewMode, remainingMinutes, samplePlan} from './src/plan';
import {paceOrigin} from './src/contracts';

const light = {bg:'#F5F5F0', card:'#fff', fg:'#0F172A', muted:'#4B5563', border:'#E2E2DA', accent:'#0E7490',
  soft:'#E3F1F3', onAccent:'#fff', green:'#166534', greenSoft:'#DCFCE7', warn:'#854D0E', warnSoft:'#FEF3C7'};
const dark = {bg:'#12161A', card:'#1B2126', fg:'#ECEFF1', muted:'#A9B4BC', border:'#2E363D', accent:'#3BB3CC',
  soft:'#163640', onAccent:'#06222A', green:'#86EFAC', greenSoft:'#12301F', warn:'#FCD34D', warnSoft:'#33290F'};
type Palette = typeof light;
type Tab = 'Today'|'Week'|'Tasks'|'Settings';
const tabs: Tab[] = ['Today','Week','Tasks','Settings'];
const icons: Record<Tab,string> = {Today:'◉', Week:'▦', Tasks:'☑', Settings:'⚙'};
const heading = Platform.OS === 'ios' ? 'Georgia' : 'serif';

function Card({children, colors}:{children:React.ReactNode;colors:Palette}) {
  return <View style={[styles.card,{backgroundColor:colors.card,borderColor:colors.border}]}>{children}</View>;
}

function Button({label,onPress,colors,secondary=false,disabled=false}:{label:string;onPress:()=>void;colors:Palette;secondary?:boolean;disabled?:boolean}) {
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[styles.button,
    {backgroundColor:secondary?colors.soft:colors.accent,opacity:disabled?0.45:pressed?0.72:1}]}>
    <Text style={[styles.buttonText,{color:secondary?colors.accent:colors.onAccent}]}>{label}</Text>
  </Pressable>;
}

function MobilePace() {
  const colors = useColorScheme()==='dark'?dark:light;
  const [tab,setTab]=useState<Tab>('Today');
  const [blocks,setBlocks]=useState<Block[]>(samplePlan.blocks);
  const [checkIn,setCheckIn]=useState<CheckIn>({sleepMinutes:480,energy:3,stress:2});
  const [mode,setMode]=useState<Mode>('steady');
  const [checkInSaved,setCheckInSaved]=useState(false);
  const [linkError,setLinkError]=useState(false);
  // Use timestamps rather than counting intervals: stays correct after backgrounding.
  const [active,setActive]=useState<{id:string;startedAt:number}|null>(null);
  const [tick,setTick]=useState(Date.now());
  useEffect(()=>{if (!active) return; const timer=setInterval(()=>setTick(Date.now()),1000);return()=>clearInterval(timer);},[active]);
  const elapsed=active?Math.max(0,Math.floor((tick-active.startedAt)/1000)):0;
  const displayTimer=`${String(Math.floor(elapsed/60)).padStart(2,'0')}:${String(elapsed%60).padStart(2,'0')}`;
  const completeCount=blocks.filter(block=>block.completed).length;
  const remaining=remainingMinutes(blocks);
  const modeLabel={push:'Ahead',steady:'Steady',recovery:'Recovery'}[mode];
  const coachText=mode==='recovery'
    ? "Keep tonight manageable. Finish the most urgent work first and protect your rest."
    : mode==='push' ? "You're in a good place to get ahead, without sacrificing sleep."
      : samplePlan.coach;
  const toggleBlock=(id:string)=>{setBlocks(old=>markDone(old,id));if(active?.id===id)setActive(null);};
  const label=(text:string)=> <Text style={[styles.muted,{color:colors.muted}]}>{text}</Text>;
  const section=(text:string)=> <Text style={[styles.section,{color:colors.fg}]}>{text}</Text>;
  const blockRow=(block:Block,showTimer:boolean)=>(
    <View key={block.id} style={[styles.block,{borderTopColor:colors.border}]}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{checked:block.completed}}
        accessibilityLabel={block.title} onPress={()=>toggleBlock(block.id)}
        style={[styles.check,{borderColor:colors.accent,backgroundColor:block.completed?colors.accent:'transparent'}]}>
        <Text style={{fontSize:17,color:colors.onAccent,fontWeight:'700'}}>{block.completed?'✓':''}</Text>
      </Pressable>
      <View style={styles.flex}>
        <Text style={[styles.blockTitle,{color:colors.fg,textDecorationLine:block.completed?'line-through':'none'}]}>{block.title}</Text>
        {label(`${block.subject} · ${block.start} · ${formatDuration(block.durationMinutes)}`)}
      </View>
      {showTimer&&!block.completed&&<Button colors={colors} secondary disabled={!!active&&active.id!==block.id} label={active?.id===block.id?`Stop ${displayTimer}`:'Start'}
        onPress={()=>{if(active?.id===block.id){setActive(null);return;} if(active)return; const now=Date.now();setTick(now);setActive({id:block.id,startedAt:now});}}/>}
    </View>
  );

  return <SafeAreaView style={[styles.safe,{backgroundColor:colors.bg}]} edges={['top','bottom']}>
    <StatusBar style={colors===dark?'light':'dark'}/>
    <View style={[styles.header,{borderBottomColor:colors.border}]}>
      <View style={styles.brandStack}>
        <Text style={[styles.brand,{color:colors.fg}]}>Pace.</Text>
        <Text style={[styles.tagline,{color:colors.muted}]}>STUDY SMARTER. REST BETTER.</Text>
      </View>
      <View style={[styles.pill,{backgroundColor:colors.soft}]}><Text style={[styles.pillText,{color:colors.accent}]}>DEV PREVIEW</Text></View>
    </View>
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <Text style={[styles.eyebrow,{color:colors.accent}]}>YOUR PACE • SAMPLE DATA</Text>
      <Text style={[styles.title,{color:colors.fg}]}>{tab==='Today'?'A little progress today.':tab==='Week'?'Your week':tab==='Tasks'?'Your tasks':'Make it yours'}</Text>
      {tab==='Today'&&<>
        <Card colors={colors}>
          <View style={styles.row}>
            {label('Tonight’s plan')}
            <View style={[styles.pill,{backgroundColor:mode==='recovery'?colors.warnSoft:colors.greenSoft}]}>
              <Text style={[styles.pillText,{color:mode==='recovery'?colors.warn:colors.green}]}>{modeLabel}</Text>
            </View>
          </View>
          <Text style={[styles.big,{color:colors.fg}]}>{formatDuration(remaining)} <Text style={[styles.muted,{color:colors.muted}]}>remaining</Text></Text>
          <View style={[styles.progress,{backgroundColor:colors.soft}]}><View style={[styles.progressFill,{backgroundColor:colors.accent,width:`${completeCount/blocks.length*100}%`}]}/></View>
          {label(`${completeCount} of ${blocks.length} blocks complete · stop by ${samplePlan.stopTime}`)}
        </Card>
        <Card colors={colors}>
          <View style={styles.row}>{section('Pace coach')}<Text style={[styles.pillText,{color:colors.accent}]}>✦ SAMPLE</Text></View>
          <Text style={[styles.body,{color:colors.fg}]}>{coachText}</Text>
        </Card>
        {section('Study blocks')}
        <Card colors={colors}>{blocks.map(b=>blockRow(b,true))}</Card>
        <Card colors={colors}>
          {section('Daily check-in')}
          {label(checkInSaved?'Saved for this demo session.':'How are you feeling today?')}
          {label('Sleep last night')}
          <View style={styles.choices}>{[360,420,480,540].map(v=><Pressable key={v} accessibilityRole="button"
            accessibilityState={{selected:checkIn.sleepMinutes===v}} onPress={()=>{setCheckIn(c=>({...c,sleepMinutes:v}));setCheckInSaved(false);}}
            style={[styles.choice,{backgroundColor:checkIn.sleepMinutes===v?colors.accent:colors.soft}]}>
              <Text style={{color:checkIn.sleepMinutes===v?colors.onAccent:colors.fg,fontWeight:'600'}}>{v/60}h</Text>
            </Pressable>)}</View>
          {(['energy','stress'] as const).map(key=><View key={key}>
            {label(key==='energy'?'Energy (low to high)':'Stress (low to high)')}
            <View style={styles.choices}>{[1,2,3,4,5].map(v=><Pressable key={v} accessibilityRole="button"
              accessibilityState={{selected:checkIn[key]===v}} onPress={()=>{setCheckIn(c=>({...c,[key]:v}));setCheckInSaved(false);}}
              style={[styles.choice,{backgroundColor:checkIn[key]===v?colors.accent:colors.soft}]}>
                <Text style={{color:checkIn[key]===v?colors.onAccent:colors.fg,fontWeight:'600'}}>{v}</Text>
              </Pressable>)}</View>
          </View>)}
          <Button colors={colors} label="Save check-in" onPress={()=>{setMode(previewMode(checkIn));setCheckInSaved(true);}}/>
        </Card>
      </>}
      {tab==='Week'&&<>
        {label('A sample week of study time and planned sleep.')}
        <Card colors={colors}>
          {section('Sleep outlook')}
          {samplePlan.week.map(day=><View style={[styles.weekRow,{borderTopColor:colors.border}]} key={day.label}>
            <View style={{width:54}}><Text style={[styles.pillText,{color:colors.fg}]}>{day.label}</Text>{label(day.date)}</View>
            <View style={styles.flex}>
              <View style={styles.row}><Text style={[styles.blockTitle,{color:colors.fg}]}>{formatDuration(day.sleepMinutes)} sleep</Text>
                <Text style={{color:day.sleepMinutes<samplePlan.sleepGoalMinutes?colors.warn:colors.green,fontWeight:'600'}}>{day.sleepMinutes>=samplePlan.sleepGoalMinutes?'On track':'Short'}</Text></View>
              <View style={[styles.progress,{backgroundColor:colors.soft}]}><View style={[styles.progressFill,{backgroundColor:day.sleepMinutes<samplePlan.sleepGoalMinutes?colors.warn:colors.accent,width:`${Math.min(day.sleepMinutes/samplePlan.sleepGoalMinutes,1)*100}%`}]}/></View>
              {label(`${formatDuration(day.studyMinutes)} study planned`)}
            </View>
          </View>)}
        </Card>
      </>}
      {tab==='Tasks'&&<>
        {label('Check off your sample assignments. Changes stay local to this session.')}
        <Card colors={colors}>{section(`${blocks.length-completeCount} remaining`)}{blocks.map(b=>blockRow(b,false))}</Card>
      </>}
      {tab==='Settings'&&<>
        <Card colors={colors}>{section('Pace mobile · v0.1.0')}{label('Native development preview. No sign-in or live student data yet.')}<Button colors={colors} label="Open existing Pace website" onPress={()=>{setLinkError(false);Linking.openURL(paceOrigin).catch(()=>setLinkError(true));}}/>{linkError&&label('Could not open the website. Try again.')}</Card>
        <Card colors={colors}>{section('Privacy first')}<Text style={[styles.body,{color:colors.fg}]}>The production app will reuse Pace’s planner, database and consent rules. This build does not upload your check-ins or assignments.</Text></Card>
        <Card colors={colors}>{section('Reset demo')}<Button colors={colors} secondary label="Reset sample plan" onPress={()=>{setBlocks(samplePlan.blocks);setMode('steady');setActive(null);setCheckIn({sleepMinutes:480,energy:3,stress:2});setCheckInSaved(false);}}/></Card>
      </>}
    </ScrollView>
    <View style={[styles.nav,{backgroundColor:colors.card,borderTopColor:colors.border}]}>
      {tabs.map(item=><Pressable key={item} onPress={()=>setTab(item)} accessibilityRole="tab" accessibilityState={{selected:tab===item}} style={styles.navItem}>
        <Text style={[styles.navIcon,{color:item===tab?colors.accent:colors.muted}]}>{icons[item]}</Text>
        <Text style={[styles.navLabel,{color:item===tab?colors.accent:colors.muted}]}>{item}</Text>
      </Pressable>)}
    </View>
  </SafeAreaView>;
}
export default function App(){return <SafeAreaProvider><MobilePace/></SafeAreaProvider>;}

const styles=StyleSheet.create({
  safe:{flex:1}, header:{paddingHorizontal:20,paddingVertical:12,minHeight:70,borderBottomWidth:StyleSheet.hairlineWidth,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  brandStack:{gap:2},brand:{fontFamily:heading,fontSize:28,fontWeight:'700'},tagline:{fontSize:9,fontWeight:'600',letterSpacing:1},
  scroll:{padding:20,paddingBottom:26,gap:14},eyebrow:{fontSize:11,letterSpacing:1.3,fontWeight:'700'},
  title:{fontFamily:heading,fontSize:29,lineHeight:36,fontWeight:'600',marginBottom:2},
  card:{borderWidth:1,borderRadius:17,padding:15,gap:8},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},flex:{flex:1},
  section:{fontFamily:heading,fontWeight:'600',fontSize:19},muted:{fontSize:13,lineHeight:20,fontWeight:'500'},
  big:{fontSize:30,fontWeight:'700'},body:{fontSize:15,lineHeight:23},
  pill:{borderRadius:14,paddingHorizontal:9,paddingVertical:6},pillText:{fontSize:11,fontWeight:'700'},
  progress:{height:7,borderRadius:4,overflow:'hidden',marginVertical:4},progressFill:{height:'100%',borderRadius:4},
  block:{flexDirection:'row',alignItems:'center',gap:10,borderTopWidth:StyleSheet.hairlineWidth,paddingVertical:12},
  blockTitle:{fontSize:15,fontWeight:'600'},check:{borderWidth:1.5,width:25,height:25,borderRadius:8,alignItems:'center',justifyContent:'center'},
  button:{minHeight:44,paddingHorizontal:13,paddingVertical:10,borderRadius:11,alignItems:'center',justifyContent:'center'},buttonText:{fontSize:13,fontWeight:'700'},
  choices:{flexDirection:'row',gap:8,marginVertical:4},choice:{flex:1,borderRadius:9,minHeight:44,alignItems:'center',justifyContent:'center'},
  weekRow:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:11,borderTopWidth:StyleSheet.hairlineWidth},
  nav:{flexDirection:'row',borderTopWidth:StyleSheet.hairlineWidth,paddingVertical:7},navItem:{flex:1,alignItems:'center',justifyContent:'center',minHeight:50},
  navIcon:{fontSize:22},navLabel:{fontSize:11,fontWeight:'600',marginTop:2},
});
