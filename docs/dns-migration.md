# blipit.net DNS migration

Last reviewed December 26, 2026, Eastern time. The owner approved a staged change of authoritative DNS to Vercel. Squarespace remains the registrar. Keep the current sites, saves and production releases in place. **Keep blipit.net and www.blipit.net on Legends until the owner explicitly approves a change after deciding Dynasty is ready for production.** Preserve the existing www redirect to Legends. The eventual [sports hub and saved-game migration](backlog.md) are separate.

## Handoff

- Preparation complete. The existing Vercel hockey project tracks gumlark/blipit-dynasty with production on the production branch and staging on main. PR previews require the preview label. The baseball project retains its own production deployment and master staging branch.
- Both Vercel nameservers answered for all four game hostnames. Six existing CNAMEs and the apex TXT matched the Squarespace zone on both servers. The apex uses Vercel routing. Check the current records again before delegation, including mail, custom hosts, delegated subdomains, TXT and CAA. Keep the live zone inventory in the provider dashboards. Do not commit private record values or credentials.
- Live DNS is still on Squarespace. All four new CNAMEs were saved and checked in Squarespace. All four received Vercel-managed HTTPS certificates. Verified Legends at both baseball addresses, www redirecting to blipit.net, both Legends staging names at 40d6f30, Dynasty at its new address and the signed-in Dynasty staging stamp at eacaf20. Hockey staging requires Vercel sign-in. The parent DS lifetime is 86,400 seconds across all 13 authoritative .net endpoints. A recursive answer of 21,600 seconds understates the signed original TTL. Both destination nameservers returned no DNSKEY.
- **DNSSEC disabled in Squarespace. Hold delegation until at least 2026-12-27 19:30 UTC (2:30 p.m. EST), then repeat the checks below.** On 2026-12-26 at 19:15:54 UTC all 13 .net endpoints returned zero DS records with .net SOA authority. The 24-hour window plus a margin starts from this observation. The original nameservers are still active. Do not restart the deactivation step.
- Immediately following deactivation some recursive caches returned intermittent SERVFAIL or timeouts. Cloudflare reported a missing signature for the apex while Google returned addresses. All four source servers still served www. HTTPS tests pinned to the Vercel destination returned Legends for the apex and a 307 to the apex for www. Check both DNS and ordinary HTTPS again before switching. Resolve any outstanding failures first.

## Requested hostnames

| Host under blipit.net | Vercel target                       | Destination         |
| --------------------- | ----------------------------------- | ------------------- |
| dynasty               | ed4c1164b7ab59e4.vercel-dns-016.com | Hockey production   |
| staging.dynasty       | ed4c1164b7ab59e4.vercel-dns-016.com | Hockey main         |
| legends               | c039416f59cf582b.vercel-dns-017.com | Baseball production |
| staging.legends       | c039416f59cf582b.vercel-dns-017.com | Baseball master     |

## Procedure for the next operator

1. Read the live delegation and registrar configuration first. Independently verify each game's Vercel project and current recommended targets. On Squarespace add any missing CNAMEs above. Stop on an unexpected conflict. Check all four over HTTPS including the two staging revisions. Also check blipit.net, www and staging. Keep the original domain serving Legends.
2. With the current zone still serving, turn off DNSSEC in Squarespace. Query every parent with a nonrecursive, DNSSEC-aware DS lookup. For example, run `dig @a.gtld-servers.net blipit.net DS +dnssec +norecurse` for a through m. Require NOERROR, no DS and a .net negative response with authority records. A timeout, SERVFAIL or a remaining DS is a failed gate. Record the last confirmed absence in UTC and wait at least 24 hours from that time. Restart the window if a DS reappears. Keep the current DNS zone available throughout.
3. Recheck parent DS, multiple validating public resolvers and both destination servers directly. Compare all existing services and verify certificate issuance works. Check apex routing, aliases and DNSSEC state in the provider consoles. Do not switch during an incident or with unexplained differences. Confirm the active agent has the owner's authorization and any browser confirmation required for the actual change.
4. At Squarespace change only the nameservers to `ns1.vercel-dns.com` and `ns2.vercel-dns.com`. Do not transfer the registration, change websites, publish a release, redirect the apex, or reapply the former DS to the unsigned zone.
5. Check authoritative .net NS and DS responses, both Vercel servers and independent validating resolvers. Verify HTTPS, redirects, source revisions and the original services again. Maintain the previous zone during cache overlap and monitor for at least 48 hours. Record the actual switch time, results and remaining issues here.

## If a check fails

Before delegation leave the existing nameservers in place. Resolve mismatches in the staged zone first. If a site fails after delegation, check the authoritative responses and repair missing records or project mappings. Escalate any rollback decision to the owner. Before an approved reversal confirm the previous servers still serve a complete zone, check the parent DS state and account for cached delegation. Do not toggle DNSSEC to fix a routing error.

See [Squarespace DNSSEC](https://support.squarespace.com/hc/en-us/articles/31094668921229-DNSSEC-for-Squarespace-domains), [Vercel nameservers](https://vercel.com/docs/domains/working-with-nameservers) and [DNSSEC timing](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-configuring-dnssec-disable.html).
