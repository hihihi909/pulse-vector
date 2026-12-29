# Pulse Vector

Play the game at https://hihihi909.github.io/pulse-vector/.

This is the canonical GitHub Pages source for Pulse Vector. The client is static, with gameplay, level editing, community browsing, and customization in index.html. A separate durable community service stores shared levels at https://pulse-vector-community-kayden.smilingether32.chatgpt.site. Its Worker source and database migration are included in community-service/.

## Publishing updates

Every game update should be committed and pushed to the main branch of hihihi909/pulse-vector. GitHub Pages publishes that branch from the repository root. Verify the live game after deployment. For changes to the community service, deploy the corresponding Worker and database migration to its existing Sites project as well.

Normal records, practice completion, custom levels and avatar choices are saved in browser local storage. Published community levels are shared across devices.
