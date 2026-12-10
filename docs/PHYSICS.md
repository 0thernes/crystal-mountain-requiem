# Physics: what is exact and what is theatre

## Exact

**Hydrogen orbitals.** The three clouds are rejection samples of |ψ|² r² for the 2p_z, 3d_z² and 3d_xz states
(`packages/core/src/orbitals.ts`). Tests check the sampled ⟨r⟩ against the textbook value
(3n² − l(l+1))/2 Bohr radii (5 for 2p, 10.5 for 3d) and the angular moment ⟨cos²θ⟩ against 3/5, 11/21 and 3/7.

**A measured position is drawn from the same distribution.** When a cloud collapses, it gathers on one of its
own samples, so the places it can collapse to occur with the probabilities |ψ|² predicts.

## Stylized

- **Looking is not measuring.** In real quantum mechanics, collapse comes from interaction with a measuring
  system, not from a gaze. The camera stands in for a detector because it makes a good game mechanic.
- **Entangled shards** show the perfect anti-correlation of a singlet state measured along one axis. They are not
  a Bell test, and nothing travels between them: neither outcome is chosen by you, so no message can be sent.
- **Flickering spires and shimmering birds** are visual metaphors for superposition, not simulations.
- Orbital sizes on screen are chosen for the landscape.

## Other simulations

Boids follow separation, alignment and cohesion with terrain avoidance. Stags are a small state machine (graze,
walk, flee) that reacts to your distance and speed. The terrain is domain-warped ridged noise with a carved lake.
