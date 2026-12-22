// Pictures of exam files. They need the session (or the doctor's key), so they
// are fetched by the app and kept only in memory while the page is open.
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import api from "../api/client";

const thumbs = new Map();
export function forgetExamImages() {
  for (const entry of thumbs.values()) entry.then(url => url && URL.revokeObjectURL(url)).catch(() => {});
  thumbs.clear();
}

// Where the bytes come from: the person's own account, or a doctor link.
export const ownSource = { path: (file, part) => `/exam-files/${file._id}/content/${part}`, headers: {} };
export const sharedSource = (token, viewKey) => ({ path: (file, part) => `/public/share/${encodeURIComponent(token)}/files/${file._id}/${part}`, headers: { "X-View-Key": viewKey } });

export async function fetchExamPart(source, file, part) {
  const response = await api.get(source.path(file, part), { responseType: "blob", headers: source.headers, timeout: 60000 });
  return response.data;
}

function thumbUrl(source, file) {
  const id = source.path(file, "thumb");
  if (!thumbs.has(id)) thumbs.set(id, fetchExamPart(source, file, "thumb").then(blob => URL.createObjectURL(blob)).catch(error => { thumbs.delete(id); throw error; }));
  return thumbs.get(id);
}

// True once the element gets near the screen, so a long gallery does not
// download everything at once.
export function useNearScreen(margin = "400px") {
  const ref = useRef(null);
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (near || !ref.current) return undefined;
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { setNear(true); observer.disconnect(); } }, { rootMargin: margin });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near, margin]);
  return [ref, near];
}

export function ExamThumb({ file, source = ownSource, hidden }) {
  const { colors } = useAppTheme();
  const [ref, near] = useNearScreen();
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!near || !file.hasThumb) return undefined;
    let active = true;
    thumbUrl(source, file).then(value => active && setUrl(value)).catch(() => active && setFailed(true));
    return () => { active = false; };
  }, [near, file._id]);
  return <View ref={ref} style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight }]}>
    {url ? <Image source={{ uri: url }} accessibilityIgnoresInvertColors style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }, hidden && { filter: "blur(14px)" }]} resizeMode="cover" />
      : file.hasThumb && !failed ? <ActivityIndicator color={colors.primary} />
        : <MaterialCommunityIcons name={file.format === "pdf" ? "file-pdf-box" : "image-outline"} size={46} color={colors.primary} />}
  </View>;
}
