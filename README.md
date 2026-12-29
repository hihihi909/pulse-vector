# Pulse Vector

Play the game at https://hihihi909.github.io/pulse-vector/.

This is the canonical GitHub Pages source for Pulse Vector. The client is static, with gameplay, level editing, community browsing, and customization in index.html. A separate durable community service stores shared levels at https://pulse-vector-community-kayden.smilingether32.chatgpt.site. Its Worker source and database migration are included in community-service/.

## Publishing updates

Every game update should be committed and pushed to the main branch of hihihi909/pulse-vector. The Pages workflow automatically builds and deploys the client on every main-branch push. The build stamps the commit and workflow run number into the game and writes version.json. Open game tabs check for a newer deployed release every 15 seconds and update automatically at a safe stopping point. Verify the live game after deployment. For changes to the community service, deploy the corresponding Worker and database migration to its existing Sites project as well.

Normal records, practice completion, custom levels and avatar choices are saved in browser local storage. Published community levels are shared across devices.
