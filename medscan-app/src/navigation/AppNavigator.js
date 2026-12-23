import React, { useEffect } from "react";
import { NavigationContainer, getPathFromState, DefaultTheme, DarkTheme, useNavigationContainerRef } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import { useAppTheme } from "../context/ThemeContext";
import { publicNavigationState } from "../utils/navigationState";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import WelcomeScreen from "../screens/WelcomeScreen";
import LoginScreen from "../screens/LoginScreen";
import RegisterScreen from "../screens/RegisterScreen";
import ForgotPasswordScreen from "../screens/ForgotPasswordScreen";
import ResetPasswordScreen from "../screens/ResetPasswordScreen";
import HomeScreen from "../screens/HomeScreen";
import AnalyzeScreen from "../screens/AnalyzeScreen";
import ResultScreen from "../screens/ResultScreen";
import HistoryScreen from "../screens/HistoryScreen";
import MonitoringScreen from "../screens/MonitoringScreen";
import ProfileScreen from "../screens/ProfileScreen";
import NotificationsScreen from "../screens/NotificationsScreen";

import ConsultationSummaryScreen from "../screens/ConsultationSummaryScreen";

import CareScreen from "../screens/CareScreen";
import VitalsScreen from "../screens/VitalsScreen";
import BmiScreen from "../screens/BmiScreen";
import CycleScreen from "../screens/CycleScreen";
import LabResultsScreen from "../screens/LabResultsScreen";
import ExamFilesScreen from "../screens/ExamFilesScreen";
import PreventiveScreen from "../screens/PreventiveScreen";
import SymptomDiaryScreen from "../screens/SymptomDiaryScreen";
import DoctorShareScreen from "../screens/DoctorShareScreen";
import SharedRecordScreen from "../screens/SharedRecordScreen";
import ConsultationModeScreen from "../screens/ConsultationModeScreen";
import PrivacyScreen from "../screens/PrivacyScreen";
import EmergencyCardScreen from "../screens/EmergencyCardScreen";
import EmergencyPublicScreen from "../screens/EmergencyPublicScreen";
import RelativeScreen from "../screens/RelativeScreen";
import RelativeFormScreen from "../screens/RelativeFormScreen";

const Stack = createNativeStackNavigator();
const pageTitles = {
  Care: "Cuidados e agenda",
  Vitals: "Sinais vitais",
  Bmi: "IMC",
  Cycle: "Ciclo menstrual",
  LabResults: "Exames ao longo do tempo",
  ExamFiles: "Meus exames",
  Preventive: "Exames preventivos",
  SymptomDiary: "Diário de sintomas",
  DoctorShare: "Compartilhar com médico",
  SharedRecord: "Prontuário compartilhado",
  ConsultationMode: "Modo consulta",
  Privacy: "Privacidade e dados",
  EmergencyCard: "Cartão de emergência",
  Relative: "Familiar",
  RelativeForm: "Cadastro de familiar",
  EmergencyPublic: "Emergência",
  Medications: "Medicamentos",
  Allergies: "Alergias",
  Vaccination: "Vacinação",
  Appointments: "Consultas",
  ConsultationSummary: "Resumo para consulta",
  Welcome: "Bem-vindo",
  Login: "Entrar",
  Register: "Criar conta",
  ForgotPassword: "Esqueci minha senha",
  ResetPassword: "Nova senha",
  Home: "Início",
  Analyze: "Análise",
  Result: "Resultado da análise",
  History: "Prontuário",
  Monitoring: "Monitoramento",
  Profile: "Perfil",
  Notifications: "Notificações"
};

const linking = {
  getPathFromState: (state, options) => getPathFromState(publicNavigationState(state), options),
  prefixes: [],
  config: {
    screens: {
      Care: "cuidados",
      Vitals: "sinais-vitais",
      Bmi: "imc",
      Cycle: "ciclo",
      LabResults: "exames",
      ExamFiles: "meus-exames",
      Preventive: "exames-preventivos",
      SymptomDiary: "diario-de-sintomas",
      DoctorShare: "compartilhar",
      SharedRecord: "compartilhado/:token",
      ConsultationMode: "modo-consulta",
      Privacy: "privacidade",
      EmergencyCard: "cartao-de-emergencia",
      Relative: "familia/:id",
      RelativeForm: "familia-cadastro",
      EmergencyPublic: "emergencia/:id?",
      Medications: "medicamentos",
      Allergies: "alergias",
      Vaccination: "vacinacao",
      Appointments: "consultas",
      ConsultationSummary: "resumo-consulta",
      Welcome: "",
      Login: "login",
      Register: "cadastro",
      ForgotPassword: "esqueci-minha-senha",
      ResetPassword: "redefinir-senha/:token?",
      Home: "inicio",
      Analyze: "analise",
      Result: "resultado",
      History: "historico",
      Monitoring: "monitoramento",
      Profile: "perfil",
      Notifications: "notificacoes"
    }
  }
};

export default function AppNavigator() {
  const { colors, isDark } = useAppTheme();
  const { sessionEnded } = useAuth();
  const navigationRef = useNavigationContainerRef();
  // The saved session expired or was ended on another device: ask to sign in again.
  useEffect(() => {
    if (sessionEnded && navigationRef.isReady()) navigationRef.reset({ index: 0, routes: [{ name: "Login", params: { logoutWarning: "Sua sessão terminou. Entre novamente para continuar." } }] });
  }, [sessionEnded]);
  const base = isDark ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, primary: colors.primary, background: colors.background, card: colors.surface, text: colors.text, border: colors.border, notification: colors.danger } };
  return (
    <NavigationContainer ref={navigationRef} theme={theme} linking={linking} documentTitle={{
      formatter: (_options, route) => `${pageTitles[route?.name] || "Seu cuidado, mais perto"} | MEDSCAN`
    }}>
      <Stack.Navigator
        initialRouteName="Welcome"
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right"
        }}
      >
        <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ statusBarStyle: "light" }} />
        <Stack.Screen name="Login" component={LoginScreen} options={{ statusBarStyle: "light" }} />
        <Stack.Screen name="Register" component={RegisterScreen} options={{ statusBarStyle: "light" }} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ statusBarStyle: "light" }} />
        <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} options={{ statusBarStyle: "light" }} />
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="Analyze" component={AnalyzeScreen} />
        <Stack.Screen name="Care" component={CareScreen} />
        <Stack.Screen name="Vitals" component={VitalsScreen} />
        <Stack.Screen name="Bmi" component={BmiScreen} />
        <Stack.Screen name="Cycle" component={CycleScreen} />
        <Stack.Screen name="LabResults" component={LabResultsScreen} />
        <Stack.Screen name="ExamFiles" component={ExamFilesScreen} />
        <Stack.Screen name="Preventive" component={PreventiveScreen} />
        <Stack.Screen name="SymptomDiary" component={SymptomDiaryScreen} />
        <Stack.Screen name="DoctorShare" component={DoctorShareScreen} />
        <Stack.Screen name="SharedRecord" component={SharedRecordScreen} />
        <Stack.Screen name="ConsultationMode" component={ConsultationModeScreen} />
        <Stack.Screen name="Privacy" component={PrivacyScreen} />
        <Stack.Screen name="EmergencyCard" component={EmergencyCardScreen} />
        <Stack.Screen name="EmergencyPublic" component={EmergencyPublicScreen} />
        <Stack.Screen name="Medications" component={CareScreen} />
        <Stack.Screen name="Allergies" component={CareScreen} />
        <Stack.Screen name="Vaccination" component={CareScreen} />
        <Stack.Screen name="Appointments" component={CareScreen} />
        <Stack.Screen name="ConsultationSummary" component={ConsultationSummaryScreen} />
        <Stack.Screen name="Result" component={ResultScreen} />
        <Stack.Screen name="History" component={HistoryScreen} />
        <Stack.Screen name="Monitoring" component={MonitoringScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="Relative" component={RelativeScreen} />
        <Stack.Screen name="RelativeForm" component={RelativeFormScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
