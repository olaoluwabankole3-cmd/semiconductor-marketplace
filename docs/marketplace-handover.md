# Marketplace milestone files

Enabled on the staging worker and the production SAGE deployment. Use only non-confidential pilot files.
Apply supabase/migrations/20261220163820_private_milestone_files.sql once before enabling SAGE_HANDOVER=true. The staging and production projects already have this migration. Disable the flag to hide the feature and stop application uploads and downloads. This does not remove stored versions or revoke the underlying authenticated RPC.

The selected designer can attach one UTF-8 engineering text file to each submission. The client and selected designer can retrieve each version, including requested revisions and completed work. The approval record tracks the milestone, not a signature on a file. Note-only submissions remain possible. Files are stored in the private database schema and follow proposal deletion. There is no public storage URL. Only non-confidential sample designs should be used. No malware scanning, end-to-end encryption or IP licensing service is provided. Treat downloaded code and constraints as untrusted.

Limits are 96 KiB per file, 12 file versions per milestone and 24 MiB of payloads across the pilot. Allowed suffixes are .sv .svh .v .vh .vhd .vhdl .txt .mem .hex .vcd .sdc. Names use ASCII letters, digits, hyphens and underscores, starting with a letter or digit. Downloads are verified against the SHA-256 digest in the thread.

## Staging acceptance check

Use two different QA members and a separate unrelated member. Post a sample brief with a two-step proposal. Delay the inbox refresh and type immediately after opening a proposal. Send must be disabled until ready and only one reply should arrive. Award the brief. Test wrong-role upload, unsupported extension, binary content and oversize before the first valid upload. Confirm none advance the project. Submit an incomplete table, request changes, submit a corrected file with the same name, approve, then submit RTL and approve. Reload on both sides and compare all downloaded bytes with the three originals. Check the guest and unrelated member cannot load the thread or download by ID. Try pairing a valid file ID with a different proposal. Confirm the approved versions and revision history remain intact.
