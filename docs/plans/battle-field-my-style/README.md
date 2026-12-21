# Battle Spirits — Battlefield Theme Design Specification

## Project Overview

Design and implement a collection of immersive Battlefield Themes for a Battle Spirits online card game.

The objective is to create distinct visual environments inspired by the atmosphere, world-building, and visual identity of different Battle Spirits anime series.

The current game already has an existing battlefield layout inspired by Yu-Gi-Oh! Master Duel.

The new Battlefield Themes should evolve this existing visual foundation into a Battle Spirits-themed experience.

This is an environment and visual-design project, not a redesign of the card game mechanics.

## 1. Core Design Philosophy

All Battlefield Themes must follow these principles:

1. Each Theme must have a unique visual identity and recognizable atmosphere.
2. Themes should represent different worlds, environments, and architectural styles.
3. All Themes must share the same battlefield geometry and gameplay layout.
4. The battlefield must remain readable and functional during gameplay.
5. Background environments must complement the cards rather than compete with them.
6. Visual quality should aim for premium 3D strategy card game environments.
7. Themes must be modular and expandable so additional Battle Spirits series can be added later.

IMPORTANT:
Do not simply change the floor texture or background color. Each Theme should feel like a completely different battlefield environment.

## 2. Selected Battlefield Themes

### Theme 01 — Grand Rolo
Series: Shounen Gekiha Dan

Visual Direction:
Ancient Fantasy Kingdom.

Environment:
- Ancient stone battlefield.
- Medieval castle architecture.
- Ancient ruins and monumental structures.
- Mountains and distant fantasy landscapes.
- Warm golden sunlight.

Color Palette:
- Ancient Gold
- Sandstone Brown
- Emerald Green
- Sky Blue

Atmosphere:
Adventure, ancient civilization, fantasy, and heroic exploration.

### Theme 02 — Futuristic Ruins
Series: Battle Spirits Brave

Visual Direction:
Post-Apocalyptic Sci-Fi.

Environment:
- Futuristic metallic battlefield.
- Ruined skyscrapers.
- Abandoned technological structures.
- Industrial machinery.
- Subtle holographic and energy elements.

Color Palette:
- Deep Navy
- Steel Gray
- Cyan
- Electric Blue

Atmosphere:
Serious, futuristic, technological, and dramatic.

### Theme 03 — Kingdom of Atlantia
Series: Sword Eyes

Visual Direction:
Royal Fantasy Kingdom.

Environment:
- Grand royal courtyard.
- Monumental castle architecture.
- Ancient stone platforms.
- Royal decorations and architectural details.
- Distant mountains and kingdom scenery.

Color Palette:
- Royal Gold
- Silver
- Deep Blue
- Stone Gray

Atmosphere:
Royalty, legendary kingdoms, ancient power, and epic fantasy.

### Theme 04 — Galactic Arena
Series: Ultimate Zero

Visual Direction:
Cosmic Dimension.

Environment:
- Floating battle platform in outer space.
- Distant planets.
- Nebula clouds.
- Galaxy backgrounds.
- Subtle cosmic energy effects.

Color Palette:
- Space Black
- Deep Purple
- Cosmic Blue
- Star Gold

Atmosphere:
Cosmic exploration, mysterious dimensions, and epic interstellar battles.

### Theme 05 — Sengoku Battlefield
Series: Burning Soul

Visual Direction:
Japanese Feudal Battlefield.

Environment:
- Traditional Japanese stone battlefield.
- Japanese castle architecture.
- Samurai-era military banners.
- Autumn maple trees.
- Traditional Japanese architectural details.

Color Palette:
- Crimson Red
- Charcoal Black
- Antique Gold
- Dark Brown

Atmosphere:
Warriors, honor, conflict, and intense battles.

### Theme 06 — Dragon Frontier
Series: Double Drive

Visual Direction:
Dragon Fantasy World.

Environment:
- Ancient stone battlefield.
- Massive mountain ranges.
- Fantasy valleys.
- Dragon-inspired architecture and monuments.
- Natural landscapes.

Color Palette:
- Emerald Green
- Dragon Gold
- Sky Blue
- Earth Brown

Atmosphere:
Adventure, dragons, nature, and legendary creatures.

### Theme 07 — Legacy of the Clash King
Series: Saga Brave

Visual Direction:
Ancient Technological Fantasy.

Environment:
- Ancient ceremonial battlefield.
- Ruined monumental structures.
- Ancient civilization mixed with advanced technology.
- Energy-powered architectural elements.
- Legendary throne or monumental landmarks.

Color Palette:
- Crimson
- Deep Navy
- Antique Gold
- Dark Stone

Atmosphere:
Legacy, ancient power, legendary conflict, and technological fantasy.

### Theme 08 — Mirage Dimension
Series: Battle Spirits Mirage

Visual Direction:
Surreal Fantasy Dimension.

Environment:
- Floating crystalline structures.
- Unreal architectural formations.
- Floating islands and platforms.
- Magical atmospheric effects.
- Dreamlike environmental composition.

Color Palette:
- Cyan
- Violet
- Silver
- Soft Blue

Atmosphere:
Mystery, illusions, supernatural dimensions, and ethereal fantasy.

### Theme 09 — Dystopian City
Series: Kakumei no Galette

Visual Direction:
Dark Dystopian World.

Environment:
- Abandoned futuristic city.
- Damaged skyscrapers.
- Industrial structures.
- Ruined urban architecture.
- Subtle neon lighting.

Color Palette:
- Near Black
- Dark Violet
- Crimson
- Muted Steel Gray

Atmosphere:
Dark, oppressive, mysterious, and dystopian.

## 3. Shared Battlefield Layout

All Themes MUST preserve the existing game board structure.

The following gameplay components must remain unchanged:

- Player 1 and Player 2 battlefield areas.
- Card placement zones.
- Reserve.
- Life.
- Deck.
- Trash.
- Burst.
- Core indicators.
- Card positions and interaction areas.
- Existing gameplay UI and controls.

Do not change:
- Game mechanics.
- Card interaction logic.
- Core management.
- Turn management.
- Player interaction logic.
- Existing responsive behavior.

The environment should be designed around the current battlefield geometry.

## 4. Environment Layer Architecture

Each Theme should consist of separate visual layers where possible.

### Layer A — Background Environment
Responsible for the world surrounding the battlefield.

Examples:
- Mountains.
- Castle silhouettes.
- Ruined cities.
- Outer space.
- Forests.
- Floating islands.

### Layer B — Battlefield Surface
Responsible for the main playable floor.

Examples:
- Ancient stone.
- Metallic platforms.
- Royal marble.
- Cosmic platforms.
- Japanese stone flooring.
- Crystalline surfaces.

### Layer C — Battlefield Borders
Responsible for the outer frame and structural details.

Examples:
- Stone walls.
- Metallic frames.
- Golden ornaments.
- Energy borders.
- Traditional architectural details.

### Layer D — Lighting and Atmosphere
Responsible for environmental mood.

Examples:
- Sunlight.
- Fog.
- Floating particles.
- Neon lighting.
- Cosmic glow.
- Subtle magical energy.

### Layer E — Gameplay UI
Existing gameplay components should remain readable and visually consistent across all Themes.

The environment must never reduce card readability or gameplay clarity.

## 5. Visual Quality Requirements

Target visual direction:

- Premium 3D strategy card game.
- High-quality environmental textures.
- Detailed but controlled architecture.
- Cinematic environmental lighting.
- Strong depth and spatial composition.
- Consistent isometric / perspective camera matching the current battlefield.
- Clear distinction between playable surfaces and decorative background.

Avoid:
- Flat generic color backgrounds.
- Excessively noisy textures.
- Overly bright effects behind cards.
- Excessive environmental objects near card zones.
- Unnecessary UI redesign.
- Repetitive environments across different Themes.

## 6. Technical Architecture

Implement Themes using a modular architecture.

Recommended conceptual structure:

BattlefieldTheme
- id
- name
- series
- description
- previewImage
- backgroundAsset
- battlefieldAsset
- borderAsset
- lightingConfiguration
- atmosphereConfiguration

Requirements:

1. Each Theme should be independently configurable.
2. Theme assets should be separated from gameplay logic.
3. Switching Themes must not reload or reset the game state.
4. The same gameplay layout must support every Theme.
5. Theme selection should be extensible for future content.
6. Missing optional visual assets should have a safe fallback.
7. Avoid duplicating the entire battlefield component for every Theme.

These are architectural requirements, not mandatory property names. Adapt them to the existing project conventions.

## 7. Implementation Workflow

Before implementation:

1. Inspect the existing project architecture.
2. Identify the current battlefield component and its rendering structure.
3. Identify existing assets and how the current Yu-Gi-Oh! Master Duel-inspired environment is implemented.
4. Determine how background, floor, lighting, and gameplay UI are currently separated.
5. Propose a modular Theme architecture that fits the existing codebase.

Implementation:

1. Preserve the existing gameplay layout.
2. Establish the shared Theme interface.
3. Implement the Theme selection mechanism.
4. Implement each environment independently.
5. Verify card readability and gameplay interactions.
6. Verify that Theme switching does not affect game state.
7. Test responsive behavior.

Do not rewrite unrelated systems or replace working gameplay components unnecessarily.

## 8. Final Design Goal

The final result should make players feel that they are entering different Battle Spirits worlds.

Grand Rolo should feel like an ancient fantasy adventure.

Futuristic Ruins should feel like a technological battlefield.

Kingdom of Atlantia should feel like a royal fantasy kingdom.

Galactic Arena should feel like an interstellar battle dimension.

Sengoku Battlefield should feel like a Japanese feudal war.

Dragon Frontier should feel like a legendary dragon world.

Legacy of the Clash King should feel like an ancient civilization with advanced technology.

Mirage Dimension should feel like a surreal supernatural dimension.

Dystopian City should feel like a dark futuristic world.

All nine environments should be visually distinct while maintaining one consistent Battle Spirits gameplay experience.

IMPORTANT:
Treat the existing battlefield screenshot and source code as the primary reference for layout and camera composition.

Do not sacrifice gameplay readability for environmental decoration.