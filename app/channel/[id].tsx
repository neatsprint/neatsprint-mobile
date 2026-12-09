import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

/**
 * `neatsprint://channel/<id>` is the documented push link shape (MOBILE_GUIDE §5); the thread
 * screen lives at `/chat/<id>`, so external links land here and are forwarded.
 */
export default function ChannelDeepLink() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  if (!id) {
    return <Redirect href="/(tabs)" />;
  }
  return <Redirect href={`/chat/${id}` as Href} />;
}
