// models: the game's icon name -> .msh files drawn on it. adjust: icons whose pose was picked by hand (radians).
'use strict';
exports.models = {
    cripple : [ 'cripple' ],
    cutterpil : [ '@#cutter_pill' ],
    fang : [ 'fang' ],
    fatman : [ 'fatman' ],
    garcia : [ 'garcia' ],
    grandma : [ 'grandma' ],
    guard : [ 'guard' ],
    harvester : [ 'harvester' ],
    headnail : [ 'headnail' ],
    hornet : [ 'hornet' ],
    hound : [ 'hound' ],
    incubus : [ 'incubus' ],
    invisible : [ 'invisible' ],
    'jet elmer' : [ 'jet_elmer' ],
    judge : [ '@#judge2' ],
    judgeslave : [ '@#judgebslave' ],
    kozow_rap : [ 'kozov' ],
    lillith : [ 'lilith' ],
    lucy : [ 'lucy' ],
    medusa_rap : [ 'medusa' ],
    messiah : [ 'mess2' ],
    nato_capitan_rap : [ 'cpt' ],
    nato_soldier_rap : [ 'nato' ],
    needle : [ 'needle' ],
    paingod : [ 'paingod' ],
    puppet : [ 'puppet' ],
    rc28 : [ 'rc28' ],
    'reverend insect' : [ 'revered_insect' ],
    'schizo family' : [ 'shizofamily' ],
    sinner : [ 'sinner3' ],
    'sister of mercy' : [ 'sister' ],
    smoke : [ 'smokerider', 'smokepilot', 'smokestrzelec' ],
    specnaz_rap : [ 'specnaz' ],
    sphinks : [ 'sfinks' ],
    squeaker : [ 'squeaker' ],
    stinger : [ 'stinger' ],
    wnuczek : [ 'wnuczek' ]
};

exports.adjust = {
    medusa_rap : {pose : {frames : [ 368 ], yaw : 0.5236, pitch : 0.15, roll : 0, persp : 0.25}, grow : 9},
    needle : {pose : {frames : [ 15 ], yaw : 0.96, pitch : 0.15, roll : 0, persp : 0.25}, grow : 9}
};
