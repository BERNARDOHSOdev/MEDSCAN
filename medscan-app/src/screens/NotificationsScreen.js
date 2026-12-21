import Columns from "../components/Columns";
import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { useDesktop, useWide, desktopPage, desktopWide } from "../utils/responsive";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import BottomTab from "../components/BottomTab";
import { CircleButton, PALETTE, PageHeader, RoundIcon, softShadow } from "../components/IosKit";

function dateGroup(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Data não informada";
  const today = new Date(), yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Hoje";
  if (date.toDateString() === yesterday.toDateString()) return "Ontem";
  return date.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: date.getFullYear() !== today.getFullYear() ? "numeric" : undefined });
}

export default function NotificationsScreen({ navigation }) {
  const { colors, styles, isDark } = useAppTheme(createStyles), pal = isDark ? PALETTE.dark : PALETTE.light, desktop = useDesktop(), wide = useWide(), { token } = useAuth();
  const [items,setItems] = useState([]), [state,setState] = useState("loading");
  const [revision,setRevision] = useState(0), [filter,setFilter] = useState("all");
  useFocusEffect(useCallback(() => {
    let active = true;
    setItems([]);
    setState(token ? "loading" : "guest");
    async function load() {
      try {
        const { data } = await api.get("/profile");
        if (!active) return;
        const settings = data.profile?.settings || {};
        if (settings.notifications === false) { setState("disabled"); return; }
        const response = await api.get("/history?personId=self");
        if (!active) return;
        if (!Array.isArray(response.data)) throw new Error("Invalid history");
        const records = [...response.data].sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0,20);
        setItems(records.map(item => ({
          id: item._id, createdAt: item.createdAt, analysis: item,
          title: item.type === "symptoms" ? "Análise do seu relato" : "Análise de exame",
          description: settings.appPreferences?.hideHealthPreviews ? "Seu registro está pronto para consultar." : item.possibleCondition || "Seu resultado está disponível no prontuário."
        })));
        setState(records.length ? "ready" : "empty");
      } catch (_) { if (active) setState("error"); }
    }
    if (token) load();
    return () => { active = false; };
  }, [token,revision]));
  const groups = useMemo(() => {
    const filtered = items.filter(item => filter === "all" || Date.parse(item.createdAt) >= Date.now() - 7*86400000);
    return filtered.reduce((result,item) => {
      const label = dateGroup(item.createdAt);
      let group = result.find(group => group.label === label);
      if (!group) { group = { label, items: [] }; result.push(group); }
      group.items.push(item);
      return result;
    }, []);
  }, [items,filter]);
  const visibleCount=groups.reduce((count,group)=>count+group.items.length,0);
  const messages = {
    guest: ["Entre para acompanhar", "Suas atualizações ficam reunidas aqui depois que você entra na conta.", "account-outline"],
    disabled: ["Você pausou as atualizações", "Reative as notificações nas configurações do seu perfil.", "bell-off-outline"],
    error: ["Não conseguimos carregar", "Tente novamente para consultar suas atualizações.", "cloud-alert"],
    empty: ["Tudo tranquilo por aqui", "Quando uma análise for salva, você poderá acessar o resultado por aqui.", "bell-check-outline"],
    filtered: ["Nenhuma atualização nesta semana", "Selecione Todas para consultar os registros anteriores.", "calendar-check-outline"]
  };
  const empty = messages[state === "ready" && !groups.length ? "filtered" : state];
  const hour = value => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}) : "";
  const back = () => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Home");
  const actions = <>
    <CircleButton label="Atualizar notificações" onPress={() => token && state !== "loading" && setRevision(value=>value+1)} colors={colors}>{state === "loading" && token ? <ActivityIndicator size="small" color={colors.primary}/> : <MaterialCommunityIcons name="refresh" size={21} color={colors.text}/>}</CircleButton>
    <CircleButton icon="cog-outline" label="Configurar notificações no perfil" onPress={() => navigation.navigate("Profile")} colors={colors} />
  </>;
  // Side column on a computer.
  const shortcuts = [
    ["bell-cog-outline", colors.primary, "Lembretes e preferências", "Remédios, consultas e avisos", () => navigation.navigate("Profile")],
    ["file-document-outline", colors.info, "Prontuário completo", "Todos os seus registros", () => navigation.navigate("History")],
    ["stethoscope", "#C4833F", "Conversar com a IA", "Conte como você está hoje", () => navigation.navigate("Analyze")]
  ];
  const footer = <View style={styles.footer}><MaterialCommunityIcons name="information-outline" size={16} color={colors.textMuted}/><Text style={styles.footerText}>Até 20 análises recentes. Gerencie suas preferências no ícone de configurações.</Text></View>;
  return <SafeAreaView style={[styles.safe,desktop && desktopPage]} edges={["top","left","right"]}>
    <ScrollView contentContainerStyle={[styles.content,desktop && desktopWide]} showsVerticalScrollIndicator={false}>
      {desktop ? null : <View style={styles.topbar}>
        <CircleButton icon="arrow-left" label="Voltar" onPress={back} colors={colors} />
        <View style={styles.topActions}>{actions}</View>
      </View>}
      <PageHeader eyebrow="Seu cuidado em dia" title="Notificações" colors={colors} desktop={desktop} right={desktop ? actions : null} />
      <Columns left={<>
      <View style={styles.toolbar}>
        <View style={styles.segment} accessibilityRole="radiogroup">{[["all","Todas"],["week","Últimos 7 dias"]].map(([key,label]) => <TouchableOpacity key={key} accessibilityRole="radio" accessibilityState={{selected:filter===key}} onPress={() => setFilter(key)} style={[styles.segmentItem,filter===key && styles.segmentOn]}><Text style={[styles.segmentText,filter===key && styles.segmentTextOn]}>{label}</Text></TouchableOpacity>)}</View>
        <Text style={styles.count}>{visibleCount} {visibleCount===1?"atualização":"atualizações"}</Text>
      </View>
      {state === "loading" ? <View style={[styles.card,styles.empty]}><ActivityIndicator color={colors.primary}/><Text style={styles.emptyCopy}>Buscando suas atualizações…</Text></View> : empty ? <View style={[styles.card,styles.empty]}>
        <RoundIcon name={empty[2]} color={colors.primary} size={72} iconSize={32} />
        <Text style={styles.emptyTitle}>{empty[0]}</Text><Text style={styles.emptyCopy}>{empty[1]}</Text>
        {state === "guest" ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Login",{returnToPrevious:true})} style={[styles.pillDark,{backgroundColor:pal.deepA}]}><Text style={styles.pillDarkText}>Entrar na conta</Text></TouchableOpacity> : state === "error" ? <TouchableOpacity accessibilityRole="button" onPress={() => setRevision(value=>value+1)} style={[styles.pillDark,{backgroundColor:pal.deepA}]}><Text style={styles.pillDarkText}>Tentar novamente</Text></TouchableOpacity> : state === "disabled" ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Profile")} style={[styles.pillDark,{backgroundColor:pal.deepA}]}><Text style={styles.pillDarkText}>Abrir configurações</Text></TouchableOpacity> : null}
      </View> : groups.map(group => <View key={group.label} style={styles.group}>
        <Text style={styles.groupLabel}>{group.label}</Text>
        <View style={styles.list}>{group.items.map((item,index) => { const symptoms = item.analysis.type==="symptoms"; return <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityLabel={`Abrir ${item.title}: ${item.description}`} onPress={() => navigation.navigate("Result",{analysis:item.analysis})} activeOpacity={0.75} style={styles.item}>
          {index>0 ? <View style={styles.divider}/> : null}
          <RoundIcon name={symptoms?"text-box-check-outline":"file-check-outline"} color={symptoms?colors.primary:colors.info} size={42} iconSize={20} />
          <View style={styles.itemCopy}>
            <View style={styles.itemHeading}><Text style={styles.itemTitle} numberOfLines={1}>{item.title}</Text><Text style={styles.time}>{hour(item.createdAt)}</Text></View>
            <Text style={styles.description} numberOfLines={2}>{item.description}</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={18} color={colors.textMuted}/>
        </TouchableOpacity>; })}</View>
      </View>)}
      </>} right={wide ? <>
        <Text accessibilityRole="header" style={styles.sideTitle}>Atalhos</Text>
        <View style={styles.list}>{shortcuts.map(([icon,color,title,text,onPress],index) => <TouchableOpacity key={title} accessibilityRole="button" onPress={onPress} activeOpacity={0.75} style={styles.item}>
          {index>0 ? <View style={styles.divider}/> : null}
          <RoundIcon name={icon} color={color} size={42} iconSize={20} />
          <View style={styles.itemCopy}><Text style={styles.itemTitle}>{title}</Text><Text style={styles.description}>{text}</Text></View>
          <MaterialCommunityIcons name="chevron-right" size={18} color={colors.textMuted}/>
        </TouchableOpacity>)}</View>
        {footer}
      </> : footer} />
    </ScrollView>
    <BottomTab navigation={navigation} active="Notifications"/>
  </SafeAreaView>;
}
const createStyles = colors => StyleSheet.create({
  safe:{flex:1,backgroundColor:colors.background},
  content:{width:"100%",maxWidth:520,alignSelf:"center",paddingHorizontal:18,paddingTop:10,paddingBottom:124,gap:14},
  sideTitle:{fontFamily,fontSize:19,fontWeight:"700",letterSpacing:-0.4,color:colors.text,marginHorizontal:4,marginTop:8},
  topbar:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginTop:4},topActions:{flexDirection:"row",gap:8},
  toolbar:{flexDirection:"row",flexWrap:"wrap",gap:12,alignItems:"center",justifyContent:"space-between",marginTop:2},
  segment:{flexDirection:"row",backgroundColor:colors.surface,borderRadius:12,padding:3,...softShadow},
  segmentItem:{paddingVertical:8,paddingHorizontal:14,borderRadius:9},
  segmentOn:{backgroundColor:colors.primaryLight},
  segmentText:{fontFamily,fontSize:13,fontWeight:"600",color:colors.textMuted},segmentTextOn:{color:colors.primary},
  count:{fontFamily,fontSize:12.5,color:colors.textMuted,marginRight:4},
  group:{gap:8},groupLabel:{fontFamily,fontSize:12.5,fontWeight:"600",letterSpacing:0.6,textTransform:"uppercase",color:colors.textMuted,marginTop:6,marginHorizontal:6},
  list:{backgroundColor:colors.surface,borderRadius:22,overflow:"hidden",...softShadow},
  item:{flexDirection:"row",alignItems:"center",gap:12,paddingVertical:12,paddingHorizontal:14,minHeight:70},
  divider:{position:"absolute",top:0,left:70,right:0,height:1,backgroundColor:colors.border},
  itemCopy:{flex:1,minWidth:0,gap:2},itemHeading:{flexDirection:"row",gap:8,justifyContent:"space-between",alignItems:"center"},
  itemTitle:{fontFamily,fontSize:14.5,fontWeight:"600",color:colors.text,flexShrink:1},time:{fontFamily,fontSize:12,color:colors.textMuted},
  description:{fontFamily,fontSize:12.5,lineHeight:17,color:colors.textMuted},
  card:{backgroundColor:colors.surface,borderRadius:26,padding:16,...softShadow},
  empty:{paddingVertical:28,paddingHorizontal:22,alignItems:"center",gap:12},
  emptyTitle:{fontFamily,fontSize:19,fontWeight:"600",letterSpacing:-0.3,color:colors.text,textAlign:"center",marginTop:4},
  emptyCopy:{fontFamily,fontSize:13.5,lineHeight:20,color:colors.textMuted,textAlign:"center",maxWidth:360},
  pillDark:{height:42,paddingHorizontal:18,borderRadius:999,alignItems:"center",justifyContent:"center",marginTop:6},pillDarkText:{fontFamily,fontSize:14,fontWeight:"600",color:"#FFFFFF"},
  footer:{flexDirection:"row",gap:8,alignItems:"flex-start",marginHorizontal:6,marginTop:4},footerText:{fontFamily,fontSize:12,lineHeight:17,color:colors.textMuted,flex:1}
});
