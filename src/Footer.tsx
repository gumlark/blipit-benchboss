import { Icon, StudioFooter } from "@gumlark/blipit-components/game";
import type { ReactNode } from "react";
import { version } from "../package.json";

export function Footer({ go, update }: { go: (to: string) => void; update?: ReactNode }) {
  const local = (href: string) => ({ href, onPress: () => go(href) });
  return (
    <StudioFooter
      className="wrap game-footer"
      version={version + " · Beta"}
      news={local("/help/whats-new")}
      update={update}
      credits={local("/credits")}
      contact={local("/contact")}
      help={{ ...local("/help"), icon: <Icon name="help" /> }}
      feedback={{
        href: "https://github.com/gumlark/blipit-benchboss/issues/new",
        icon: <Icon name="contact" />,
      }}
    />
  );
}
