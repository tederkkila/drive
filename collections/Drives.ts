import type { CollectionConfig, Field } from 'payload'
import { revalidateTag } from "next/cache";
import { gameCacheTags } from "@/modules/games/server/cache-tags";
import {
    getAbsolutePosition,
    calculateAbsoluteDriveDistance
} from "@/modules/drives/ui/fieldCalculations";

const getDriveGameId = (doc: Record<string, unknown>) => {
    const game = doc.game;

    if (typeof game === "string") {
        return game;
    }

    if (typeof game === "object" && game !== null && "id" in game) {
        return String(game.id);
    }

    return null;
};

export const Drives: CollectionConfig = {
    slug: 'drives',
    admin: {
        useAsTitle: "driveTitle",
    },
    hooks: {
        afterChange: [
            ({ doc }) => {
                const gameId = getDriveGameId(doc);

                if (!gameId) return;

                revalidateTag(gameCacheTags.gameWithDrives(gameId), "max");
                revalidateTag(gameCacheTags.gameDrives(gameId), "max");
            },
        ],
        afterDelete: [
            ({ doc }) => {
                const gameId = getDriveGameId(doc);

                if (!gameId) return;

                revalidateTag(gameCacheTags.gameWithDrives(gameId), "max");
                revalidateTag(gameCacheTags.gameDrives(gameId), "max");
            },
        ],
        // Use a collection-level beforeChange hook to update the title on save
        beforeChange: [
            async ({ data, req }) => {

                const driveNumber = data?.driveNumber || 'No Drive Number';
                const gameId = data?.game || 'No Game';
                const teamId = data?.possessingTeam || 'No Team';

                // console.log('driveNumber', driveNumber);
                // console.log('gameId', gameId);
                // console.log('teamId', teamId);

                if (!gameId || !teamId) {
                    data.profileTitle = `New Drive - ${driveNumber}`;
                    return data;
                }

                try {
                    // Fetch the game details only once during the write operation
                    const gameDocid = typeof gameId === 'object' ? gameId.id : gameId;
                    const gameDoc = await req.payload.findByID({
                        collection: 'games',
                        id: gameDocid,
                        depth: 0,
                    });

                    const teamDocid = typeof teamId === 'object' ? teamId.id : teamId;
                    const teamDoc = await req.payload.findByID({
                        collection: 'teams',
                        id: teamDocid,
                        depth: 0,
                    });

                    if (gameDoc && teamDoc) {
                        const gameName = gameDoc.name || '';
                        const teamName = teamDoc.abbreviation || '';
                        const name = `${gameName} ${teamName}`.trim() || 'Unnamed User';
                        data.driveTitle = `${name} | Drive ${driveNumber.toString().padStart(3, '0')}`;
                    }
                } catch (error) {
                    data.driveTitle = `Drive Creation In Progress (${driveNumber})`;
                }

                // console.log('data.driveTitle', data.driveTitle);
                return data;
            }
        ]
    },
    fields: [
        {
            name: 'driveTitle',
            type: 'text',
            admin: {
                hidden: true, // Hides it from the edit form view if you don't need it there
            },
        },


        // Relationships
        { name: 'game', type: 'relationship', relationTo: 'games', required: true, maxDepth: 2 },
        { name: 'possessingTeam', type: 'relationship', relationTo: 'teams',  },

        {type: "group", label: "Drive MetaData", fields: [
            // Drive Metadata
            {type: "row", fields: [
                { name: 'driveNumber', type: 'number', required: true, index: true, admin: { width: '15%' }, },
                { name: 'direction', type: 'select', options: ['left', 'right'], required: true, admin: { width: '15%' }, },
                { name: 'startFieldPosition', type: 'number', required: true }, // e.g., "Own 25"
                { name: 'result', type: 'select',
                    options: [
                        'touchdown',
                        'field_goal',
                        'interception',
                        'fumble_lost',
                        'turnover_on_downs',
                        'punt',
                        'end_of_period',
                    ]
                }, // e.g., "Touchdown", "Punt", "Interception"

            ]},
        ]},

        // Embedded Plays Array
        {
            name: 'plays',
            type: 'array',
            admin: {
                components: {
                    RowLabel: '@/components/payload/PlayRowLabel#PlayRowLabel',
                },
                initCollapsed: true,
            },
            fields: [
                {type: "row", fields: [
                        { name: 'playNumber', type: 'number', required: false, admin: { hidden: true, width: '15%' }, },
                        { name: 'quarter', type: 'number', required: true, admin: { width: '15%' }, },
                        { name: 'down', type: 'select', required: true, admin: { width: '15%' },
                            options: [
                                { label: '1', value: '1' },
                                { label: '2', value: '2' },
                                { label: '3', value: '3' },
                                { label: '4', value: '4' },
                                { label: 'XP', value: 'XP' },
                            ],
                            validate: (val: unknown) => {
                                if (val === undefined || val === null || val === '') {
                                    return 'This field is required'
                                }

                                if ([1, 2, 3, 4, '1', '2', '3', '4', 'XP'].includes(val as never)) {
                                    return true
                                }

                                return 'Down must be 1, 2, 3, 4, or XP'
                            },
                        },
                        { name: 'yardsToGo', title: "Distance", type: 'number', required: true, admin: { width: '15%' }, },
                        {
                            name: 'hash', type: 'select',
                            options: [
                                'left',
                                'middle',
                                'right',
                            ],
                            required: true,
                        },
                    ]
                },
                {
                    type: "row", fields: [
                        { name: 'youTubeStart', type: "number", required: true,
                            admin: {
                                components: {
                                    Field: '@/components/payload/TimePickerInput#TimePickerInput', // Path to your custom component
                                },
                            }
                        },
                        { name: 'youTubeEnd', type: "number", required: true,
                            admin: {
                                components: {
                                    Field: '@/components/payload/TimePickerInput#TimePickerInput', // Path to your custom component
                                },
                            }
                        },
                    ]
                },
                { name: 'description', type: 'textarea', required: true },
                {
                    type: "row", fields: [
                        {
                            name: 'playType', type: 'select',
                            options: [
                                'run',
                                'pass',
                                'punt',
                                'field_goal',
                                'extra_point',
                                'penalty',
                                'timeout',
                            ]
                        },
                        { name: 'startFieldPosition', type: 'number', required: true, admin: { width: '15%' }, },
                        { name: 'endFieldPosition', type: 'number', required: true, admin: { width: '15%' }, },

                        {name: 'yardsGained', type: 'number', required: true,
                            admin: {
                                readOnly: true,
                                width: '15%'
                            },
                            hooks: {
                                beforeChange: [
                                    ({ siblingData, data }) => {
                                        const start = siblingData?.startFieldPosition;
                                        const end = siblingData?.endFieldPosition;
                                        const direction = data?.direction;


                                        if (typeof start === 'number' && typeof end === 'number') {

                                            // console.log('start', start);
                                            // console.log('end', end);

                                            const absoluteStart = getAbsolutePosition(start, direction)
                                            const absoluteEnd = getAbsolutePosition(end, direction)

                                            // console.log('absoluteStart', absoluteStart);
                                            // console.log('absoluteEnd', absoluteEnd);
                                            // console.log('direction', direction);
                                            // console.log(calculateAbsoluteDriveDistance(absoluteStart, absoluteEnd, direction))

                                            return calculateAbsoluteDriveDistance(absoluteStart, absoluteEnd, direction);

                                        }

                                        return 0;

                                    }
                                ]
                            }
                        },

                    ]
                },
                { type: 'group', label: 'Penalty Details', fields: [
                        { type: 'row', fields: [
                                { name: 'penalty', type: 'text', required: false,
                                    admin: {
                                        description: "Enter Comma-separated list of penalties (ex. False Start, Offensive Holding)",
                                    }
                                },

                                { name: 'penaltyYards', type: 'number', required: false, admin: { width: '15%'} },
                            ]
                        },
                        { name: 'nullifyPlay', label: 'Penalty nullifies play', type: 'checkbox', required: false,
                            admin: {
                                description: "Check to nullify gains on this play an only use the penalty yards.",
                            }
                        },
                    ]
                },

            ],
        },
    ] as Field[],
}
