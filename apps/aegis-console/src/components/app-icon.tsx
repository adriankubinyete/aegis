import { client, unwrap } from "../api";
import { apiUrl } from "../config";
import { Avatar, AvatarEditor } from "./avatar";

/** An app's icon, or its initials on its own color. */
export function AppIcon({ id, url, name, size = 28 }: { id: string; url: string | null; name: string; size?: number }) {
  return <Avatar url={url && apiUrl(url)} name={name} seed={id} size={size} />;
}

export function AppIconEditor({ appId, url, name, onDone }: { appId: string; url: string | null; name: string; onDone: () => void }) {
  const params = { params: { path: { id: appId } } };
  return (
    <AvatarEditor
      url={url && apiUrl(url)}
      name={name}
      seed={appId}
      upload={(image) => unwrap(client.PUT("/admin/apps/{id}/icon", { ...params, body: { image } }))}
      remove={() => unwrap(client.DELETE("/admin/apps/{id}/icon", params))}
      onDone={onDone}
    />
  );
}
