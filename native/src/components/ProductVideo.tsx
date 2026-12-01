import { View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import { fileUrl } from '@/lib/api';
import { radius } from '@/lib/theme';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Plays a product video (MP4 or WebM) with the phone's own controls. */
export function ProductVideo({ url, style }: { url: string; style?: StyleProp<ViewStyle> }) {
  const src = fileUrl(url) ?? url;
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#000}video{width:100%;height:100%;object-fit:contain;background:#000}</style></head>
<body><video src="${esc(src)}" controls playsinline preload="metadata"></video></body></html>`;
  return (
    <View style={[{ height: 220, borderRadius: radius.md, overflow: 'hidden', backgroundColor: '#000' }, style]}>
      <WebView
        source={{ html, baseUrl: src }}
        originWhitelist={['*']}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        scrollEnabled={false}
        style={{ backgroundColor: '#000' }}
      />
    </View>
  );
}
