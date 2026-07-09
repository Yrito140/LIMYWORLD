# 1. Clear everything above first (so we don't delete our own blocks)
fill -20 64 -20 20 90 20 air

# 2. Build the floor base at sea level (y=63)
fill -10 63 -10 10 63 10 quartz_block
fill -11 63 -7 11 63 7 quartz_block
fill -7 63 -11 7 63 11 quartz_block

# 3. Inner glass pattern (water look)
fill -8 63 -8 8 63 8 light_blue_stained_glass
fill -9 63 -5 9 63 5 light_blue_stained_glass
fill -5 63 -9 5 63 9 light_blue_stained_glass

# 4. Central spawn point
fill -2 63 -2 2 63 2 quartz_pillar
setblock 0 63 0 sea_lantern
setblock 0 64 0 light_weighted_pressure_plate

# 5. Borders (stairs)
fill -10 64 -11 10 64 -11 quartz_stairs[facing=south]
fill -10 64 11 10 64 11 quartz_stairs[facing=north]
fill -11 64 -10 -11 64 10 quartz_stairs[facing=east]
fill 11 64 -10 11 64 10 quartz_stairs[facing=west]

# 6. Corner pillars and lighting
fill -11 64 -11 -11 66 -11 quartz_pillar
setblock -11 67 -11 sea_lantern
fill 11 64 -11 11 66 -11 quartz_pillar
setblock 11 67 -11 sea_lantern
fill -11 64 11 -11 66 11 quartz_pillar
setblock -11 67 11 sea_lantern
fill 11 64 11 11 66 11 quartz_pillar
setblock 11 67 11 sea_lantern

# 7. Move world spawn to the center
setworldspawn 0 64 0

# 8. Set weather and time
weather clear 1000000
gamerule doDaylightCycle false
gamerule doWeatherCycle false
time set day
