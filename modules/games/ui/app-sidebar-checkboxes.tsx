"use client";

import React, {useState, useEffect, useTransition} from "react"
import { ChevronRight, Search } from "lucide-react"

import { TeamSwitcher } from "@/modules/games/ui/team-switcher"
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
    Sidebar,
    SidebarContent,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader, SidebarInput,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarRail,
} from "@/components/ui/sidebar"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { useQueryStates, parseAsArrayOf, parseAsInteger, parseAsString, debounce } from "nuqs"
import { Trash2, ChevronDown, ChevronUp } from "lucide-react"
import { Label } from "@/components/ui/label";
import { useGameVideo } from "@/modules/games/ui/GameContext";
import { useTRPC } from "@/trpc/client";
import { useQuery } from "@tanstack/react-query";
import { Drive, Team } from "@/payload-types"

const data = {
    //versions: ["NZL"/*, "AUS U18"*/],
    navMain: [
        // {
        //     title: "Drive Number",
        //     url: "#",
        //     items: [
        //         {
        //             title: "001",
        //             url: "#",
        //         },
        //         {
        //             title: "002",
        //             url: "#",
        //         },
        //         {
        //             title: "003",
        //             url: "#",
        //         },
        //     ],
        // },
        {
            title: "Play Type",
            group: "playType",
            items: [
                {
                    title: "Run",
                    id: "run",
                },
                {
                    title: "Pass",
                    id: "pass",
                },
                {
                    title: "Penalty",
                    id: "penalty",
                },
            ],
        },
        {
            title: "Down",
            group: "down",
            items: [
                {
                    title: "1st Down",
                    id: "1",
                },
                {
                    title: "2nd Down",
                    id: "2",
                    isActive: true,
                },
                {
                    title: "3rd Down",
                    id: "3",
                },
                {
                    title: "4th Down",
                    id: "4",
                },
                {
                    title: "Extra Point",
                    id: "XP",
                },
            ],
        },
        {
            title: "Distance",
            group: "distance",
            items: [
                {
                    title: "0-3 yards",
                    id: "3",
                },
                {
                    title: "4-6 yards",
                    id: "6",
                },
                {
                    title: "7-10 yards",
                    id: "10",
                },
                {
                    title: "10+ yards",
                    id: "long",
                },
            ],
        },
        {
            title: "Hash",
            group: "hash",
            items: [
                {
                    title: "Left Hash",
                    id: "left",
                },
                {
                    title: "Middle of Field",
                    id: "middle",
                },
                {
                    title: "Right Hash",
                    id: "right",
                },
            ],
        },
        {
            title: "Gain (yards)",
            group: "gain",
            items: [
                {
                    title: "Loss (<0) ",
                    id: "loss",
                },
                {
                    title: "No Gain (0)",
                    id: "no",
                },
                {
                    title: "Short (1-4)",
                    id: "short",
                },
                {
                    title: "Medium (5-8)",
                    id: "medium",
                },
                {
                    title: "Long (9+)",
                    id: "long",
                },
                {
                    title: "Explosive (15+)",
                    id: "explosive",
                },
            ],
        },
        {
            title: "Field Position",
            group: "fieldPosition",
            items: [
                {
                    title: "Backed-Up (-1 to -20)",
                    id: "backedUp",
                },
                {
                    title: "Midfield (-20 to 40)",
                    id: "midfield",
                },
                {
                    title: "Green Zone (40-20)",
                    id: "greenZone",
                },
                {
                    title: "Red Zone (20-5)",
                    id: "redZone",
                },
                {
                    title: "Goal Line (5-0)",
                    id: "goalLine",
                },
            ],
        },

    ],
}

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
    gameId: string;
}

function hasPopulatedPossessingTeam(
    drive: Drive,
): drive is Drive & { possessingTeam: Team; plays: NonNullable<Drive["plays"]> } {
    return (
        typeof drive.possessingTeam === "object" &&
        drive.possessingTeam !== null &&
        Array.isArray(drive.plays) &&
        drive.plays.length > 0
    );
}

export function AppSidebar({ gameId, ...props }: AppSidebarProps) {

    const groupParsers = {
        search: parseAsString
            .withOptions({
                // clearOnDefault: true,
                limitUrlUpdates: debounce(500),
                shallow: false,
            })
            .withDefault(""),
        team: parseAsString.withDefault(""),
        playType: parseAsArrayOf(parseAsString).withDefault([]),
        down: parseAsArrayOf(parseAsString).withDefault([]),
        distance: parseAsArrayOf(parseAsString).withDefault([]),
        hash: parseAsArrayOf(parseAsString).withDefault([]),
        gain: parseAsArrayOf(parseAsString).withDefault([]),
        fieldPosition: parseAsArrayOf(parseAsString).withDefault([]),
        drive: parseAsArrayOf(parseAsInteger).withDefault([]),
        playId: parseAsString.withDefault(""),
    }

    const [groupStates, setGroupStates] = useQueryStates(groupParsers)

    const [localSearch, setLocalSearch] = useState(groupStates.search);
    const [hasMounted, setHasMounted] = useState(false);

    const { expandedDriveIds, setExpandedDriveIds, triggerPause } = useGameVideo();

    const trpc = useTRPC();

    const { data: game, isLoading } = useQuery(
            trpc.games.getGameWithDrives.queryOptions(
                { gameId },
                {
                    enabled: !!gameId,
                    staleTime: 30 * 60 * 1000,
                    gcTime: 60 * 60 * 1000,
                    refetchOnWindowFocus: false,
                },
            )
    );

    const driveList = game?.drives.map((drive) => ({
        id: drive.id,
        driveNumber: drive.driveNumber,
    })) ?? [];

    const teams = game ? [game.homeTeam, game.awayTeam] : [];

    const teamDriveCounts = teams.reduce<Record<string, number>>((acc, team) => {
        acc[team.id] = game?.drives.filter((drive) => {
            if (typeof drive.possessingTeam !== "object" || drive.possessingTeam === null) {
                return false;
            }

            return drive.possessingTeam.id === team.id;
        }).length ?? 0;

        return acc;
    }, {});

    const defaultTeamId = game?.drives
        .filter(hasPopulatedPossessingTeam)
        .toSorted((a, b) => a.plays[0].youTubeStart - b.plays[0].youTubeStart)
        [0]?.possessingTeam.id;

    const selectedTeamId = groupStates.team || defaultTeamId || teams[0]?.id || "";

    const visibleDriveList = game?.drives
        .filter((drive) => {
            if (!selectedTeamId) return true;
            if (typeof drive.possessingTeam !== "object" || drive.possessingTeam === null) return false;

            return drive.possessingTeam.id === selectedTeamId;
        })
        .map((drive) => ({
            id: drive.id,
            driveNumber: drive.driveNumber,
        })) ?? [];

    const driveIds = visibleDriveList.map((drive) => drive.id);
    const allExpanded = driveIds.length > 0 && expandedDriveIds.length === driveIds.length;

    const urlExpandedDriveIndexes = groupStates.drive;
    const urlExpandedDriveIds = urlExpandedDriveIndexes
        .map((driveNumber) => driveIds[driveNumber - 1])
        .filter(Boolean);

    const expandedDriveIdsKey = expandedDriveIds.join(",");
    const urlExpandedDriveIdsKey = urlExpandedDriveIds.join(",");

    useEffect(() => {
        setHasMounted(true);
    }, []);

    useEffect(() => {
        if (driveIds.length === 0) return;
        if (urlExpandedDriveIdsKey === expandedDriveIdsKey) return;

        setExpandedDriveIds(urlExpandedDriveIds);
    }, [
        driveIds.length,
        urlExpandedDriveIdsKey,
        expandedDriveIdsKey,
        urlExpandedDriveIds,
        setExpandedDriveIds,
    ]);

    useEffect(() => {
        setLocalSearch(groupStates.search);
    }, [groupStates.search]);

    useEffect(() => {
        if (!defaultTeamId) return;
        if (groupStates.team) return;

        setGroupStates({ team: defaultTeamId });
    }, [defaultTeamId, groupStates.team, setGroupStates]);

    const toggleAllDrives = () => {
        if (allExpanded) {
            setExpandedDriveIds([]);
            setGroupStates({ drive: null });
        } else {
            const allDriveNumbers = driveIds.map((_, index) => index + 1);
            setExpandedDriveIds(driveIds);
            setGroupStates({ drive: allDriveNumbers });
        }
    };

    // 1. Initialize the transition hook
    const [, startTransition] = useTransition();

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        // 2. Instant high-priority UI paint
        setLocalSearch(value);

        // 3. Batch URL/Query computation as a low-priority transition
        startTransition(() => {
            setGroupStates({ search: value });
        });
    };

    const totalActiveFilters = Object.entries(groupStates).reduce(
        (acc, [key, value]) => {

            //don't count the expandedDriveIds
            if (key === 'drive' || key === 'playId' || key === 'team') {
                return acc;
            }

            //If it's your search string, count it as exactly 1 if it has text inside
            if (key === 'search') {
                return acc + (typeof value === 'string' && value.trim() !== '' ? 1 : 0);
            }

            // 2. Otherwise, treat it as your checkbox arrays and count the selected items
            return acc + (Array.isArray(value) ? value.length : 0);
        },
        0
    );

    const hasSelectedPlay = groupStates.playId.trim() !== "";
    const isClearDisabled = totalActiveFilters === 0 && !hasSelectedPlay

    const handleClearAllGroups = () => {

        const shouldPauseVideo = groupStates.playId.trim() !== "";

        const clearedState = Object.keys(groupParsers).reduce((acc, key) => {

            // don't clear expanded drives
            if (key === "drive") {
                return acc;
            }

            acc[key as keyof typeof groupParsers] = null
            return acc
        }, {} as Partial<Record<keyof typeof groupParsers, null>>)

        setGroupStates(clearedState)

        if (shouldPauseVideo) {
            triggerPause();
        }
    }

    const handleGroupChange = (groupKey: keyof typeof groupParsers, title: string, checked: boolean) => {

        // TypeScript safe lookup of the current array state
        const currentValues = (groupStates[groupKey] ?? []) as string[]

        const newValues = checked
            ? [...currentValues, title]
            : currentValues.filter((v) => v !== title)

        // Dynamically update only the specific URL parameter group
        setGroupStates({
            [groupKey]: newValues.length > 0 ? newValues : null
        })
    }

    const handleTeamChange = (teamId: string) => {
        const shouldPauseVideo = groupStates.playId.trim() !== "";

        setExpandedDriveIds([]);
        setGroupStates({
            team: teamId,
            drive: null,
            playId: null,
        });

        if (shouldPauseVideo) {
            triggerPause();
        }
    }

    return (
        <Sidebar {...props}>
            <SidebarHeader>

                <TeamSwitcher
                    teams={teams}
                    selectedTeamId={selectedTeamId}
                    onTeamChange={handleTeamChange}
                    teamDriveCounts={teamDriveCounts}
                />

                <div className="px-4 py-2 border-b">
                    <div className="flex flex-col gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            className="w-full justify-start gap-2 text-xs"
                            onClick={toggleAllDrives}
                            disabled={!hasMounted || isLoading || driveIds.length === 0}                        >
                            {allExpanded ? (
                                <>
                                    <ChevronUp className="h-3.5 w-3.5" />
                                    <span>Close all drives</span>
                                </>
                            ) : (
                                <>
                                    <ChevronDown className="h-3.5 w-3.5" />
                                    <span>Open all drives</span>
                                </>
                            )}
                        </Button>

                        <Button
                            variant="outline"
                            size="sm"
                            disabled={isClearDisabled}
                            className="w-full justify-start gap-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive data-disabled:opacity-50 data-disabled:pointer-events-none"
                            onClick={handleClearAllGroups}
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>
                                Clear all filters {totalActiveFilters > 0 && `(${totalActiveFilters})`}
                            </span>
                        </Button>
                    </div>
                </div>

                {/*<SearchForm />*/}
                <SidebarGroup className="py-0">
                    <SidebarGroupContent className="relative">
                        <Label htmlFor="search" className="sr-only">
                            Search
                        </Label>
                        <SidebarInput
                            id="search"
                            type="text"
                            placeholder="Search by term..."
                            value={localSearch}
                            onChange={handleSearchChange}
                            className="pl-8"
                        />
                        <Search className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 opacity-50 select-none" />
                    </SidebarGroupContent>
                </SidebarGroup>


            </SidebarHeader>
            <SidebarContent className="gap-0">
                {/* We create a collapsible SidebarGroup for each parent. */}
                {data.navMain.map((item) => {

                    const groupKey = item.group as keyof typeof groupParsers
                    const activeGroupValues = (groupStates[groupKey] ?? []) as string[]

                    return (
                    <Collapsible
                        key={item.title}
                        title={item.title}
                        defaultOpen
                        className="group/collapsible"
                    >
                        <SidebarGroup>
                            <SidebarGroupLabel
                                asChild
                                className="group/label text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                            >
                                <CollapsibleTrigger>
                                    {item.title}{" "}
                                    <ChevronRight className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-90" />
                                </CollapsibleTrigger>
                            </SidebarGroupLabel>
                            <CollapsibleContent>
                                <SidebarGroupContent>
                                    <SidebarMenu>

                                        {item.items.map((subItem) => {

                                            const isChecked = activeGroupValues.includes(subItem.id)

                                            return (
                                                <SidebarMenuItem key={subItem.title + subItem.id}>
                                                    <SidebarMenuButton asChild>
                                                        <label className="flex w-full items-center gap-2 cursor-pointer select-none">
                                                            <Checkbox
                                                                id={subItem.id}
                                                                checked={isChecked}
                                                                onCheckedChange={(checked) =>
                                                                    handleGroupChange(groupKey, subItem.id, !!checked)
                                                                }
                                                            />
                                                            <span>{subItem.title}</span>
                                                        </label>
                                                    </SidebarMenuButton>
                                                </SidebarMenuItem>
                                            )
                                        })}
                                    </SidebarMenu>
                                </SidebarGroupContent>
                            </CollapsibleContent>
                        </SidebarGroup>
                    </Collapsible>
                )}
                )}
            </SidebarContent>
            <SidebarRail />
        </Sidebar>
    )
}
