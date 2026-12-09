import { Redirect } from 'expo-router';

/** Errands live inside Orders now (with an Errand tag); old links land there. */
export default function Errands() {
  return <Redirect href="/activity" />;
}
