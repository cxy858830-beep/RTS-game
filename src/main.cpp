#include <SFML/Graphics.hpp>
#include <vector>
#include <cmath>
#include <algorithm>
#include <iostream>
#include <fstream>
#include <queue>
#include <limits>
#include <unordered_map>
#include <string>
#include <cstdio>
#include <cstdlib>
#include <filesystem>

constexpr float GRID_CELL_SIZE = 64.f;

static int gNextUnitId = 1;
static int gNextBuildingId = 1;

struct UnitType {
    std::string name;
    float buildTime;
    int hp;
    int attack;
    float speed;
    int cost;
    sf::Color color;
    float radius;
    // combat
    float attackCooldown = 0.f; // seconds between shots
    float attackRange = 0.f; // effective range
    float projectileSpeed = 0.f;
    int projectileDamage = 0;
    float splashRadius = 0.f; // 0 = single target, > 0 = AoE splash radius
};

static std::vector<UnitType> unitTypes = {
    // name, buildTime, hp, attack, speed, cost, color, radius, attackCooldown, attackRange, projectileSpeed, projectileDamage
    {"建造机器人", 3.0f, 200, 10, 80.0f, 50, sf::Color(200,180,100), 14.f, 0.f, 0.f, 0.f, 0},
    {"无人机", 1.5f, 60, 3, 220.0f, 75, sf::Color(180,200,255), 8.f, 0.4f, 5.f * GRID_CELL_SIZE, 600.f, 3},
    {"地面机器人", 2.2f, 120, 10, 140.0f, 100, sf::Color(150,255,150), 12.f, 1.0f, 3.f * GRID_CELL_SIZE, 300.f, 10}
};

// 新增：炮塔（数值与地面机器人相同，但不能移动）
// 索引默认为 3（紧跟在现有 unitTypes 之后）
static const int TURRET_TYPE = 3;
static const int ARTILLERY_TYPE = 4;
static const int BOMBER_TYPE = 5;
static const int MISSILE_TRUCK_TYPE = 6;
static const int AA_TRUCK_TYPE = 7;
static const int SNIPER_TRUCK_TYPE = 8;
static const int ASSAULT_TANK_TYPE = 9;
static const int REPAIR_TRUCK_TYPE = 10;
static const int MACHINE_GUN_TOWER_TYPE = 11;
static const int MISSILE_SILO_TYPE = 12;
static const int LASER_TOWER_TYPE = 13;
static const int REPAIR_STATION_TYPE = 14;
static const int MINING_MACHINE_TYPE = 15;
static const int MOTHERSHIP_TYPE = 16;
static const int DRONE_TYPE = 17;
constexpr float BOMBER_SEARCH_RANGE = 30.f * GRID_CELL_SIZE;
constexpr int BOMBER_BOMB_COUNT = 3;
constexpr float BOMBER_BOMB_INTERVAL = 0.45f;
constexpr int MISSILE_TRUCK_VOLLEY_COUNT = 15;
constexpr int MISSILE_TRUCK_TARGET_POOL_COUNT = 20;
constexpr float MISSILE_TRUCK_SPLASH_DAMAGE = 5.f;
constexpr float MISSILE_TRUCK_SPLASH_RADIUS = 1.f * GRID_CELL_SIZE;
constexpr float MISSILE_MAX_FLIGHT_TIME = 15.f;
constexpr float MISSILE_MAX_LAUNCHER_DISTANCE = 60.f * GRID_CELL_SIZE;
constexpr float MISSILE_TRUCK_PROJECTILE_SPEED = 520.f * 0.75f * 0.8f * 0.9f;
constexpr float AA_TRUCK_INTERCEPT_RANGE = 20.f * GRID_CELL_SIZE;
constexpr int AA_TRUCK_INTERCEPT_COUNT = 50;
constexpr float REPAIR_TRUCK_HEAL_RANGE = 6.f * GRID_CELL_SIZE;
constexpr float REPAIR_TRUCK_HEAL_INTERVAL = 0.5f;
constexpr int REPAIR_TRUCK_HEAL_AMOUNT = 3;
constexpr float REPAIR_STATION_HEAL_RANGE = 8.f * GRID_CELL_SIZE;
constexpr int REPAIR_STATION_HEAL_AMOUNT = 5;
constexpr int MOTHERSHIP_DRONE_CAP = 10;
constexpr float MOTHERSHIP_DRONE_FOLLOW_RADIUS = 52.f;
constexpr float MOTHERSHIP_DRONE_WAIT_TIME = 5.f;
constexpr float MOTHERSHIP_DRONE_SORTIE_TIME = 5.f;
constexpr float MOTHERSHIP_DRONE_SEARCH_RANGE = 30.f * GRID_CELL_SIZE;

// 采矿机常量
constexpr float MINING_MACHINE_PRODUCTION_RATE = 5.f; // 每秒产出信用点
constexpr float MINING_PRODUCTION_INTERVAL = 1.f;

static inline bool isStaticStructureType(int type) {
    return type == TURRET_TYPE || type == MACHINE_GUN_TOWER_TYPE || type == MISSILE_SILO_TYPE ||
           type == LASER_TOWER_TYPE || type == REPAIR_STATION_TYPE || type == MINING_MACHINE_TYPE;
}

static inline bool isPlaceableStructureType(int type) {
    return isStaticStructureType(type);
}

// 将炮塔追加到 unitTypes，使 UI 自动显示建造按钮
// 注意：炮塔速度为 0，射击属性与地面机器人一致
static struct _add_turret_helper {
    _add_turret_helper() {
        UnitType t;
        t.name = "炮塔";
        t.buildTime = unitTypes[2].buildTime;
        t.hp = unitTypes[2].hp;
        t.attack = unitTypes[2].attack;
        t.speed = 0.f; // 不能移动
        t.cost = unitTypes[2].cost;
        t.color = unitTypes[2].color;
        t.radius = unitTypes[2].radius;
        t.attackCooldown = unitTypes[2].attackCooldown;
        t.attackRange = unitTypes[2].attackRange * 2.f;
        t.projectileSpeed = unitTypes[2].projectileSpeed;
        t.projectileDamage = unitTypes[2].projectileDamage;
        unitTypes.push_back(t);
    }
} _addTurretInstance;

static struct _add_artillery_helper {
    _add_artillery_helper() {
        UnitType a;
        a.name = "炮兵";
        a.buildTime = 5.0f;
        a.hp = 150;
        a.attack = 0;
        a.speed = 80.0f; // same as builder
        a.cost = 150;
        a.color = sf::Color(160, 80, 200);
        a.radius = 15.f;
        a.attackCooldown = 10.f;
        a.attackRange = 25.f * GRID_CELL_SIZE;
        a.projectileSpeed = 400.f;
        a.projectileDamage = 100;
        a.splashRadius = 2.f * GRID_CELL_SIZE; // 2格范围伤害
        unitTypes.push_back(a);
    }
} _addArtilleryInstance;

static struct _add_bomber_helper {
    _add_bomber_helper() {
        UnitType b;
        b.name = "轰炸机";
        b.buildTime = 6.0f;
        b.hp = 100;
        b.attack = 0;
        b.speed = unitTypes[2].speed; // same as ground robot
        b.cost = 120;
        b.color = sf::Color(240, 120, 40);
        b.radius = 13.f;
        b.attackCooldown = 0.f;
        b.attackRange = 0.f;
        b.projectileSpeed = 0.f;
        b.projectileDamage = 0;
        b.splashRadius = 0.f;
        unitTypes.push_back(b);
    }
} _addBomberInstance;

static struct _add_missile_truck_helper {
    _add_missile_truck_helper() {
        UnitType m;
        m.name = "导弹车";
        m.buildTime = 7.0f;
        m.hp = 200;
        m.attack = 0;
        m.speed = unitTypes[ARTILLERY_TYPE].speed;
        m.cost = 220;
        m.color = sf::Color(90, 210, 210);
        m.radius = 16.f;
        m.attackCooldown = 12.f;
        m.attackRange = 70.f * GRID_CELL_SIZE;
        m.projectileSpeed = MISSILE_TRUCK_PROJECTILE_SPEED;
        m.projectileDamage = 10;
        m.splashRadius = MISSILE_TRUCK_SPLASH_RADIUS;
        unitTypes.push_back(m);
    }
} _addMissileTruckInstance;

static struct _add_aa_truck_helper {
    _add_aa_truck_helper() {
        UnitType aa;
        aa.name = "防空车";
        aa.buildTime = 6.0f;
        aa.hp = 160;
        aa.attack = 0;
        aa.speed = unitTypes[2].speed;
        aa.cost = 180;
        aa.color = sf::Color(120, 180, 255);
        aa.radius = 15.f;
        aa.attackCooldown = 5.f;
        aa.attackRange = AA_TRUCK_INTERCEPT_RANGE;
        aa.projectileSpeed = 0.f;
        aa.projectileDamage = 0;
        aa.splashRadius = 0.f;
        unitTypes.push_back(aa);
    }
} _addAaTruckInstance;

static struct _add_sniper_truck_helper {
    _add_sniper_truck_helper() {
        UnitType s;
        s.name = "狙击车";
        s.buildTime = 4.5f;
        s.hp = 80;
        s.attack = 0;
        s.speed = 120.f;
        s.cost = 130;
        s.color = sf::Color(230, 230, 120);
        s.radius = 11.f;
        s.attackCooldown = 2.8f;
        s.attackRange = 16.f * GRID_CELL_SIZE;
        s.projectileSpeed = 900.f;
        s.projectileDamage = 45;
        s.splashRadius = 0.f;
        unitTypes.push_back(s);
    }
} _addSniperTruckInstance;

static struct _add_assault_tank_helper {
    _add_assault_tank_helper() {
        UnitType a;
        a.name = "突击坦克";
        a.buildTime = 6.0f;
        a.hp = 320;
        a.attack = 0;
        a.speed = 70.f;
        a.cost = 210;
        a.color = sf::Color(80, 120, 180);
        a.radius = 18.f;
        a.attackCooldown = 1.6f;
        a.attackRange = 5.f * GRID_CELL_SIZE;
        a.projectileSpeed = 360.f;
        a.projectileDamage = 18;
        a.splashRadius = 0.75f * GRID_CELL_SIZE;
        unitTypes.push_back(a);
    }
} _addAssaultTankInstance;

static struct _add_repair_truck_helper {
    _add_repair_truck_helper() {
        UnitType r;
        r.name = "维修车";
        r.buildTime = 4.0f;
        r.hp = 130;
        r.attack = 0;
        r.speed = 110.f;
        r.cost = 140;
        r.color = sf::Color(120, 230, 160);
        r.radius = 13.f;
        r.attackCooldown = 0.f;
        r.attackRange = 0.f;
        r.projectileSpeed = 0.f;
        r.projectileDamage = 0;
        r.splashRadius = 0.f;
        unitTypes.push_back(r);
    }
} _addRepairTruckInstance;

static struct _add_machine_gun_tower_helper {
    _add_machine_gun_tower_helper() {
        UnitType mg;
        mg.name = "机枪塔";
        mg.buildTime = 4.0f;
        mg.hp = 240;
        mg.attack = 0;
        mg.speed = 0.f;
        mg.cost = 160;
        mg.color = sf::Color(110, 150, 110);
        mg.radius = 15.f;
        mg.attackCooldown = 0.18f;
        mg.attackRange = 6.f * GRID_CELL_SIZE;
        mg.projectileSpeed = 850.f;
        mg.projectileDamage = 4;
        mg.splashRadius = 0.f;
        unitTypes.push_back(mg);
    }
} _addMachineGunTowerInstance;

static struct _add_missile_silo_helper {
    _add_missile_silo_helper() {
        UnitType silo;
        silo.name = "导弹井";
        silo.buildTime = 8.0f;
        silo.hp = 360;
        silo.attack = 0;
        silo.speed = 0.f;
        silo.cost = 300;
        silo.color = sf::Color(120, 120, 150);
        silo.radius = 20.f;
        silo.attackCooldown = 9.0f;
        silo.attackRange = 45.f * GRID_CELL_SIZE;
        silo.projectileSpeed = 260.f;
        silo.projectileDamage = 85;
        silo.splashRadius = 2.5f * GRID_CELL_SIZE;
        unitTypes.push_back(silo);
    }
} _addMissileSiloInstance;

static struct _add_laser_tower_helper {
    _add_laser_tower_helper() {
        UnitType lt;
        lt.name = "激光塔";
        lt.buildTime = 5.5f;
        lt.hp = 190;
        lt.attack = 0;
        lt.speed = 0.f;
        lt.cost = 190;
        lt.color = sf::Color(255, 90, 180);
        lt.radius = 14.f;
        lt.attackCooldown = 0.8f;
        lt.attackRange = 8.f * GRID_CELL_SIZE;
        lt.projectileSpeed = 1000.f;
        lt.projectileDamage = 18;
        lt.splashRadius = 0.f;
        unitTypes.push_back(lt);
    }
} _addLaserTowerInstance;

static struct _add_repair_station_helper {
    _add_repair_station_helper() {
        UnitType rs;
        rs.name = "修理站";
        rs.buildTime = 5.0f;
        rs.hp = 280;
        rs.attack = 0;
        rs.speed = 0.f;
        rs.cost = 180;
        rs.color = sf::Color(80, 220, 140);
        rs.radius = 17.f;
        rs.attackCooldown = 0.f;
        rs.attackRange = 0.f;
        rs.projectileSpeed = 0.f;
        rs.projectileDamage = 0;
        rs.splashRadius = 0.f;
        unitTypes.push_back(rs);
    }
} _addRepairStationInstance;

// 采矿机：建造机器人在矿上建造后自动产出信用点
static struct _add_mining_machine_helper {
    _add_mining_machine_helper() {
        UnitType mm;
        mm.name = "采矿机";
        mm.buildTime = 4.0f;
        mm.hp = 200;
        mm.attack = 0;
        mm.speed = 0.f;
        mm.cost = 100;
        mm.color = sf::Color(255, 215, 0);
        mm.radius = 15.f;
        mm.attackCooldown = 0.f;
        mm.attackRange = 0.f;
        mm.projectileSpeed = 0.f;
        mm.projectileDamage = 0;
        mm.splashRadius = 0.f;
        unitTypes.push_back(mm);
    }
} _addMiningMachineInstance;

// 母舰：可移动飞行单位，自动自愈、生产小型无人机、发射导弹
static struct _add_mothership_helper {
    _add_mothership_helper() {
        UnitType ms;
        ms.name = "母舰";
        ms.buildTime = 12.0f;
        ms.hp = 1500;
        ms.attack = 0;
        ms.speed = 60.f;
        ms.cost = 1000;
        ms.color = sf::Color(180, 100, 255);
        ms.radius = 28.f;
        ms.attackCooldown = 0.20f;   // 导弹发射间隔 0.2s（每秒5发）
        ms.attackRange = 10.f * GRID_CELL_SIZE;
        ms.projectileSpeed = 480.f;
        ms.projectileDamage = 8;
        ms.splashRadius = 0.5f * GRID_CELL_SIZE;
        unitTypes.push_back(ms);
    }
} _addMothershipInstance;

// 小型无人机：由母舰自动生成，自动追踪并攻击敌人，死亡时爆炸
static struct _add_drone_helper {
    _add_drone_helper() {
        UnitType dr;
        dr.name = "小型无人机";
        dr.buildTime = 0.f;  // 不可从建筑生产
        dr.hp = 30;
        dr.attack = 0;
        dr.speed = 280.0f;
        dr.cost = 0;
        dr.color = sf::Color(200, 180, 255);
        dr.radius = 6.f;
        dr.attackCooldown = 0.6f;
        dr.attackRange = 6.f * GRID_CELL_SIZE;
        dr.projectileSpeed = 600.f;
        dr.projectileDamage = 2;
        dr.splashRadius = 0.f;
        unitTypes.push_back(dr);
    }
} _addDroneInstance;

// 矿石节点 - 采矿机必须放置在上面才能产出
struct OreNode {
    sf::Vector2f pos;
    sf::CircleShape shape;
    int occupyingFaction = 0; // 0=无主, 1/2/3/4=被该阵营采矿机占据
    OreNode() {}
    OreNode(const sf::Vector2f &p) : pos(p) {
        shape.setPointCount(4);
        shape.setRadius(14.f);
        shape.setOrigin(sf::Vector2f(14.f, 14.f));
        shape.setPosition(p);
        shape.setFillColor(sf::Color(255, 215, 0));  // 金色
        shape.setOutlineThickness(1.5f);
        shape.setOutlineColor(sf::Color(180, 140, 0));
    }
};

struct Unit {
    int id;
    int type = 0;
    int faction = 1;
    int hp = 100;
    int maxHp = 100;
    int attack = 0;
    int cost = 0;
    sf::CircleShape shape;
    sf::Vector2f target;
    std::vector<sf::Vector2f> path;
    size_t pathIndex = 0;
    bool moving = false;
    bool selected = false;
    float speed = 120.0f;
    float attackTimer = 0.f;
    float healTimer = 0.f;   // 建造机器人治疗计时器
    // 轰炸机专用状态
    int bomberState = 0;        // 0=待机, 1=飞向目标, 2=投弹, 3=返航
    sf::Vector2f bomberHome;    // 出生/返回位置
    sf::Vector2f bomberTarget;  // 目标位置
    int bomberBombsLeft = 0;    // 剩余炸弹数
    float bomberBombTimer = 0.f;// 投弹计时器
    // 母舰：无人机产出计时器
    float droneTimer = 0.f;
    float regenTimer = 0.f;
    // 小型无人机：追踪的目标ID
    int droneTargetId = -1;
    int parentMothershipId = -1;
    int droneMissionState = 0;   // 0=跟随/返航, 1=出击
    float droneMissionTimer = 0.f;
    // 采矿机：记录附着矿石节点索引
    int attachedOreIdx = -1;
    float miningTimer = 0.f;
    Unit(const sf::Vector2f &pos = sf::Vector2f(0.f, 0.f), int typeIndex = 0, int faction_ = 1) : id(gNextUnitId++), type(typeIndex), faction(faction_), target(pos) {
        if (typeIndex >= 0 && typeIndex < static_cast<int>(unitTypes.size())) {
            const auto &tpl = unitTypes[typeIndex];
            shape.setRadius(tpl.radius);
            shape.setOrigin(sf::Vector2f(tpl.radius, tpl.radius));
            shape.setPosition(pos);
            // polygon shape per type
            if      (typeIndex == 0)               shape.setPointCount(6);  // builder: hexagon
            else if (typeIndex == 1)               shape.setPointCount(4);  // drone: diamond
            else if (typeIndex == 2)               shape.setPointCount(5);  // ground robot: pentagon
            else if (typeIndex == TURRET_TYPE)     { shape.setPointCount(4); shape.setRotation(sf::degrees(45.f)); } // turret: square
            else if (typeIndex == ARTILLERY_TYPE)  shape.setPointCount(8);  // artillery: octagon
            else if (typeIndex == BOMBER_TYPE)        shape.setPointCount(3);  // bomber: triangle
            else if (typeIndex == MISSILE_TRUCK_TYPE)  shape.setPointCount(6);  // missile truck: hex vehicle
            else if (typeIndex == AA_TRUCK_TYPE)       shape.setPointCount(4);  // anti-air truck: square vehicle
            else if (typeIndex == SNIPER_TRUCK_TYPE)   shape.setPointCount(3);  // sniper truck: wedge
            else if (typeIndex == ASSAULT_TANK_TYPE)   shape.setPointCount(8);  // assault tank: heavy octagon
            else if (typeIndex == REPAIR_TRUCK_TYPE)   shape.setPointCount(4);  // repair truck: utility square
            else if (typeIndex == MACHINE_GUN_TOWER_TYPE) { shape.setPointCount(4); shape.setRotation(sf::degrees(45.f)); }
            else if (typeIndex == MISSILE_SILO_TYPE)    shape.setPointCount(8);
            else if (typeIndex == LASER_TOWER_TYPE)     shape.setPointCount(6);
            else if (typeIndex == REPAIR_STATION_TYPE)  shape.setPointCount(4);
            else if (typeIndex == MINING_MACHINE_TYPE)  shape.setPointCount(4);
            else if (typeIndex == MOTHERSHIP_TYPE)      shape.setPointCount(8);
            else if (typeIndex == DRONE_TYPE)           shape.setPointCount(6);
            // faction colour palettes
            static const sf::Color f1c[] = {sf::Color(220,185,60), sf::Color(80,210,240), sf::Color(80,220,80), sf::Color(100,160,220), sf::Color(200,120,240)};
            static const sf::Color f2c[] = {sf::Color(220,130,50), sf::Color(240,100,100),sf::Color(220,60,60), sf::Color(190,40,40),   sf::Color(160,60,200)};
            static const sf::Color f3c[] = {sf::Color(60,210,130), sf::Color(120,255,200),sf::Color(80,255,160),sf::Color(40,190,140),  sf::Color(160,240,120)}; // ‍:teal
            static const sf::Color f4c[] = {sf::Color(240,180,30), sf::Color(255,200,60), sf::Color(230,160,20),sf::Color(200,120,10),  sf::Color(255,210,80)};  // 敌人4:orange
            const sf::Color *pal = (faction_ == 1) ? f1c : (faction_ == 2) ? f2c : (faction_ == 3) ? f3c : f4c;
            shape.setFillColor((typeIndex >= 0 && typeIndex < 5) ? pal[typeIndex] : tpl.color);
            if (typeIndex == BOMBER_TYPE) shape.setRotation(sf::degrees(-90.f)); // 三角形头朝右
            shape.setOutlineThickness(2.5f);
            sf::Color outlineCol = (faction_ == 1) ? sf::Color(20, 35, 110) : (faction_ == 3) ? sf::Color(10, 80, 10) : (faction_ == 4) ? sf::Color(100, 50, 0) : sf::Color(90, 10, 10);
            shape.setOutlineColor(outlineCol);
            speed = tpl.speed;
            hp = tpl.hp;
            maxHp = tpl.hp;
            attack = tpl.attack;
            cost = tpl.cost;
            if (typeIndex == BOMBER_TYPE) bomberHome = pos;
        } else {
            shape.setRadius(12.f);
            shape.setOrigin(sf::Vector2f(12.f, 12.f));
            shape.setPosition(pos);
            shape.setFillColor(sf::Color(100, 150, 255));
            shape.setOutlineThickness(2.f);
            shape.setOutlineColor(sf::Color::Black);
        }
    }
    void update(float dt, const std::vector<Unit> &allUnits) {
        // basic path following movement
        sf::Vector2f pos = shape.getPosition();
        sf::Vector2f desiredMove(0.f, 0.f);
        sf::Vector2f goal(0.f, 0.f);
        bool hasGoal = false;
        if (pathIndex < path.size()) {
            goal = path[pathIndex];
            hasGoal = true;
            float dx = goal.x - pos.x;
            float dy = goal.y - pos.y;
            float dist = std::hypot(dx, dy);
            float step = speed * dt;
            if (dist <= step) {
                desiredMove = sf::Vector2f(dx, dy); // move to goal (may be modified by separation)
            } else {
                desiredMove = sf::Vector2f(dx / dist * step, dy / dist * step);
            }
        }

        // separation: push units apart if they overlap or too close
        // 无人机、静态建筑和轰炸机不参与碰撞分离
        sf::Vector2f separation(0.f, 0.f);
        bool doSeparation = (type != 1 && !isStaticStructureType(type) && type != BOMBER_TYPE &&
                             type != MOTHERSHIP_TYPE && type != DRONE_TYPE);
        if (doSeparation) {
            for (const auto &other : allUnits) {
                if (other.id == id) continue;
                if (other.hp <= 0) continue;
                // 无人机、静态建筑和轰炸机也不对其他单位施加推力
                if (other.type == 1 || isStaticStructureType(other.type) || other.type == BOMBER_TYPE ||
                    other.type == MOTHERSHIP_TYPE || other.type == DRONE_TYPE) continue;
                sf::Vector2f op = other.shape.getPosition();
                sf::Vector2f diff(pos.x - op.x, pos.y - op.y); // vector from other to me
                float d = std::hypot(diff.x, diff.y);
                float minDist = shape.getRadius() + other.shape.getRadius() + 2.f; // small gap
                if (d < 1e-4f) {
                    // nearly coincident; nudge in arbitrary direction
                    separation += sf::Vector2f( (std::rand() % 100 - 50) * 0.01f, (std::rand() % 100 - 50) * 0.01f );
                } else if (d < minDist) {
                    float overlap = minDist - d;
                    separation += sf::Vector2f(diff.x / d * overlap, diff.y / d * overlap);
                }
            }
        }

        const float AVOIDANCE_COEFF = 2.5f; // tune: how strongly units push away per second
        sf::Vector2f sepMove = separation * AVOIDANCE_COEFF * dt;

        // apply movement + separation
        if (desiredMove.x != 0.f || desiredMove.y != 0.f) {
            shape.move(desiredMove + sepMove);
            // after moving, check if we've reached the goal (within small epsilon)
            if (hasGoal) {
                sf::Vector2f newPos = shape.getPosition();
                float remaining = std::hypot(goal.x - newPos.x, goal.y - newPos.y);
                float arriveThreshold = shape.getRadius() + 2.f;
                if (remaining <= arriveThreshold) {
                    // advance without snapping to avoid visible jump
                    pathIndex++;
                    if (pathIndex >= path.size()) {
                        moving = false;
                        path.clear();
                        pathIndex = 0;
                    }
                }
            }
        } else if (sepMove.x != 0.f || sepMove.y != 0.f) {
            // not moving along a path, but still apply separation
            shape.move(sepMove);
        }
    }
    void setSelected(bool s) {
        selected = s;
        shape.setOutlineColor(s ? sf::Color::Yellow : sf::Color::Black);
    }
};

struct Squad {
    std::vector<int> members; // unit ids
};

struct Building {
    int id = 0;
    sf::RectangleShape shape;
    int faction = 1;
    float prodCooldown = 5.0f;
    float prodTimer = 0.0f;
    bool selected = false;
    std::vector<int> buildQueue;
    float buildProgress = 0.0f;
    int hp = 500;
    int maxHp = 500;
    Building(const sf::Vector2f &pos = sf::Vector2f(0.f, 0.f)) {
        id = gNextBuildingId++;
        shape.setSize(sf::Vector2f(48.f, 48.f));
        shape.setOrigin(sf::Vector2f(shape.getSize().x / 2.f, shape.getSize().y / 2.f));
        shape.setPosition(pos);
        shape.setFillColor(sf::Color(180, 120, 100));
        shape.setOutlineThickness(2.f);
        shape.setOutlineColor(sf::Color::Black);
        maxHp = 500;
        hp = maxHp;
    }
};

struct ConstructionJob {
    int id = 0;
    int type = 0;
    int count = 0;
    float progress = 0.f;
    std::vector<int> assignedBuilders; // unit ids
    // 如果为手动放置构建（例如炮塔），placementPos 表示放置坐标
    sf::Vector2f placementPos = sf::Vector2f(0.f, 0.f);
    bool manualPlacement = false;
};
static inline bool segmentCircleIntersectT(const sf::Vector2f &a, const sf::Vector2f &b, const sf::Vector2f &c, float r, float &outT) {
    sf::Vector2f d(b.x - a.x, b.y - a.y);
    sf::Vector2f f(a.x - c.x, a.y - c.y);
    float A = d.x*d.x + d.y*d.y;
    float B = 2.f * (f.x*d.x + f.y*d.y);
    float C = f.x*f.x + f.y*f.y - r*r;
    if (C <= 0.f) { outT = 0.f; return true; }
    if (A <= 1e-8f) {
        return false;
    }
    float disc = B*B - 4.f*A*C;
    if (disc < 0.f) return false;
    float sd = std::sqrt(disc);
    float t1 = (-B - sd) / (2.f*A);
    float t2 = (-B + sd) / (2.f*A);
    float t = std::numeric_limits<float>::infinity();
    if (t1 >= 0.f && t1 <= 1.f) t = t1;
    if (t2 >= 0.f && t2 <= 1.f) t = std::min(t, t2);
    if (t == std::numeric_limits<float>::infinity()) return false;
    outT = t;
    return true;
}

// Liang-Barsky algorithm for segment-rectangle intersection. rect is axis-aligned.
static inline bool segmentRectIntersectionT(const sf::Vector2f &a, const sf::Vector2f &b, const sf::FloatRect &rect, float &outT) {
    float u1 = 0.f, u2 = 1.f;
    sf::Vector2f d(b.x - a.x, b.y - a.y);
    auto clip = [&](float p, float q)->bool {
        if (std::abs(p) < 1e-8f) {
            if (q < 0.f) return false;
            return true;
        }
        float r = q / p;
        if (p < 0.f) {
            if (r > u2) return false;
            if (r > u1) u1 = r;
        } else {
            if (r < u1) return false;
            if (r < u2) u2 = r;
        }
        return true;
    };
    float xmin = rect.position.x;
    float ymin = rect.position.y;
    float xmax = rect.position.x + rect.size.x;
    float ymax = rect.position.y + rect.size.y;
    if (!clip(-d.x, a.x - xmin)) return false;
    if (!clip(d.x, xmax - a.x)) return false;
    if (!clip(-d.y, a.y - ymin)) return false;
    if (!clip(d.y, ymax - a.y)) return false;
    if (u1 > u2) return false;
    outT = u1;
    return true;
}

// utility to convert between world and grid coordinates
static inline sf::Vector2i worldToGrid(const sf::Vector2f &pos, const sf::Vector2f &origin, float cellSize) {
    return sf::Vector2i(static_cast<int>(std::floor((pos.x - origin.x) / cellSize)), static_cast<int>(std::floor((pos.y - origin.y) / cellSize)));
}

static inline sf::Vector2f gridToWorld(const sf::Vector2i &cell, const sf::Vector2f &origin, float cellSize) {
    return sf::Vector2f(origin.x + (cell.x + 0.5f) * cellSize, origin.y + (cell.y + 0.5f) * cellSize);
}

struct Projectile {
    sf::CircleShape shape;
    sf::Vector2f vel;
    float damage = 0.f;
    int ownerFaction = 0;
    int ownerType = -1;   // 发射者单位类型，用于轰炸机免疫检测
    float splashRadius = 0.f;
    float splashDamage = 10.f;
    int ownerUnitId = -1;
    sf::Vector2f launchPos = sf::Vector2f(0.f, 0.f);
    int homingTargetId = -1;
    float flightTime = 0.f;
    bool alive = true;
    Projectile() {}
    Projectile(const sf::Vector2f &pos, const sf::Vector2f &v, float d, float r = 3.f, sf::Color c = sf::Color::Red) : vel(v), damage(d), alive(true) {
        shape.setRadius(r);
        shape.setOrigin(sf::Vector2f(r, r));
        shape.setPosition(pos);
        shape.setFillColor(c);
        shape.setOutlineThickness(0.f);
    }
};

// 爆炸特效
struct Explosion {
    sf::Vector2f pos;
    float maxRadius;
    float lifetime;
    float maxLifetime;
    bool alive = true;
    Explosion(const sf::Vector2f &p, float r, float dur = 0.6f)
        : pos(p), maxRadius(r), lifetime(dur), maxLifetime(dur), alive(true) {}
};

struct LaserBeam {
    sf::Vector2f start;
    sf::Vector2f end;
    float lifetime;
    float maxLifetime;
    bool alive = true;
    LaserBeam(const sf::Vector2f &s, const sf::Vector2f &e, float dur = 0.12f)
        : start(s), end(e), lifetime(dur), maxLifetime(dur), alive(true) {}
};

// Map terrain: vertical river in center and a single horizontal bridge
static const sf::FloatRect RIVER_RECT(sf::Vector2f((6400.f/2.f) - 400.f, 0.f), sf::Vector2f(800.f, 4800.f));
// bridge spans the full river width; center vertically
static const sf::FloatRect BRIDGE_RECT(sf::Vector2f(RIVER_RECT.position.x, (4800.f/2.f) - 60.f), sf::Vector2f(RIVER_RECT.size.x, 120.f));
static const bool FACTION2_AI_ENABLED = true;

// 队伍判断: 阵营1(player)+3(AI盟友) = 队1; 阵营2+4(AI敌人) = 队2
static inline int getTeam(int faction) {
    return (faction == 1 || faction == 3) ? 1 : 2;
}

std::vector<sf::Vector2f> computePathAStar(const sf::Vector2f &start, const sf::Vector2f &goal, const std::vector<Building> &buildings, float cellSize = GRID_CELL_SIZE, bool ignoreRiver = false) {
    // define bounding box around start and goal
    float margin = cellSize * 4.f;
    float minX = std::min(start.x, goal.x) - margin;
    float minY = std::min(start.y, goal.y) - margin;
    float maxX = std::max(start.x, goal.x) + margin;
    float maxY = std::max(start.y, goal.y) + margin;

    // expand bounding to include buildings
    for (const auto &b : buildings) {
        auto rect = b.shape.getGlobalBounds();
        minX = std::min(minX, rect.position.x - margin);
        minY = std::min(minY, rect.position.y - margin);
        maxX = std::max(maxX, rect.position.x + rect.size.x + margin);
        maxY = std::max(maxY, rect.position.y + rect.size.y + margin);
    }

    sf::Vector2f origin(std::floor(minX / cellSize) * cellSize, std::floor(minY / cellSize) * cellSize);
    int width = static_cast<int>(std::ceil((maxX - origin.x) / cellSize));
    int height = static_cast<int>(std::ceil((maxY - origin.y) / cellSize));
    if (width <= 0 || height <= 0) return {};

    auto inBounds = [&](int gx, int gy){ return gx >= 0 && gy >= 0 && gx < width && gy < height; };

    std::vector<char> blocked(width * height, 0);
    // 基地碰撞笼已移除，建筑不再阻止寻路

    // mark river-covered cells as blocked (except on the bridge), unless caller allows river traversal
    if (!ignoreRiver) {
        for (int gy = 0; gy < height; ++gy) {
            for (int gx = 0; gx < width; ++gx) {
                sf::Vector2f cellCenter = gridToWorld({gx, gy}, origin, cellSize);
                if (RIVER_RECT.contains(cellCenter) && !BRIDGE_RECT.contains(cellCenter)) {
                    blocked[gx + gy * width] = 1;
                }
            }
        }
    }

    sf::Vector2i startCell = worldToGrid(start, origin, cellSize);
    sf::Vector2i goalCell  = worldToGrid(goal, origin, cellSize);
    if (!inBounds(startCell.x, startCell.y) || !inBounds(goalCell.x, goalCell.y)) return {};

    auto idx = [&](int gx, int gy){ return gx + gy * width; };

    // If start or goal on blocked cell, fallback empty path (caller can handle)
    if (blocked[idx(startCell.x, startCell.y)]) return {};

    const double INF = std::numeric_limits<double>::infinity();
    std::vector<double> gScore(width * height, INF);
    std::vector<int>   parent(width * height, -1);
    auto heuristic = [&](int gx, int gy){
        double dx = (goalCell.x - gx);
        double dy = (goalCell.y - gy);
        return std::hypot(dx, dy);
    };

    struct Node { double f; int index; };
    struct Cmp { bool operator()(Node const &a, Node const &b) const { return a.f > b.f; } };
    std::priority_queue<Node, std::vector<Node>, Cmp> open;

    int startIdx = idx(startCell.x, startCell.y);
    gScore[startIdx] = 0.0;
    open.push({heuristic(startCell.x, startCell.y), startIdx});

    std::vector<std::pair<int,int>> neighbors = {{1,0},{-1,0},{0,1},{0,-1},{1,1},{1,-1},{-1,1},{-1,-1}};
    bool found = false;
    int goalIdx = idx(goalCell.x, goalCell.y);

    while (!open.empty()) {
        auto cur = open.top(); open.pop();
        int ci = cur.index;
        int cx = ci % width;
        int cy = ci / width;
        if (ci == goalIdx) { found = true; break; }
        for (auto &d : neighbors) {
            int nx = cx + d.first;
            int ny = cy + d.second;
            if (!inBounds(nx, ny)) continue;
            int ni = idx(nx, ny);
            if (blocked[ni]) continue;
            double moveCost = (d.first != 0 && d.second != 0) ? std::sqrt(2.0) : 1.0;
            double tentative = gScore[ci] + moveCost;
            if (tentative < gScore[ni]) {
                gScore[ni] = tentative;
                parent[ni] = ci;
                double f = tentative + heuristic(nx, ny);
                open.push({f, ni});
            }
        }
    }

    if (!found) return {};

    // reconstruct path
    std::vector<sf::Vector2f> path;
    int cur = goalIdx;
    while (cur != -1 && cur != startIdx) {
        int gx = cur % width;
        int gy = cur / width;
        path.push_back(gridToWorld({gx, gy}, origin, cellSize));
        cur = parent[cur];
    }
    std::reverse(path.begin(), path.end());
    return path;
}

int main(int argc, char** argv) {
    const unsigned int winW = 1024, winH = 768;
    sf::RenderWindow window(sf::VideoMode({static_cast<unsigned int>(winW), static_cast<unsigned int>(winH)}), "RTS Prototype");
    window.setFramerateLimit(60);

    sf::View view = window.getDefaultView();
    // 尝试加载系统字体用于 UI 文本（优先从可执行文件目录的 assets/fonts）
    sf::Font font;
    bool fontLoaded = false;
    std::filesystem::path exeDir;
    if (argc > 0) {
        try { exeDir = std::filesystem::absolute(argv[0]).parent_path(); }
        catch (...) { exeDir = std::filesystem::current_path(); }
    } else {
        exeDir = std::filesystem::current_path();
    }
    std::vector<std::string> fontCandidates;
    fontCandidates.reserve(12);
    fontCandidates.push_back((exeDir / "assets" / "fonts" / "Songti.ttc").string());
    fontCandidates.push_back((exeDir / "assets" / "fonts" / "STHeiti-Medium.ttc").string());
    fontCandidates.push_back((exeDir / "assets" / "fonts" / "NotoSansSC-Regular.otf").string());
    fontCandidates.push_back((exeDir / "assets" / "fonts" / "SourceHanSansSC-Regular.otf").string());
    fontCandidates.push_back("assets/fonts/STHeiti-Medium.ttc");
    fontCandidates.push_back("assets/fonts/NotoSansSC-Regular.otf");
    fontCandidates.push_back("assets/fonts/SourceHanSansSC-Regular.otf");
    fontCandidates.push_back(std::string("/Users/") + std::getenv("USER") + "/Library/Fonts/STHeiti Medium.ttc");
    fontCandidates.push_back("/Library/Fonts/Arial.ttf");
    fontCandidates.push_back("/System/Library/Fonts/PingFang.ttc");
    fontCandidates.push_back("/System/Library/Fonts/STHeiti Medium.ttc");
    fontCandidates.push_back("/System/Library/Fonts/SFNSDisplay.ttf");
    fontCandidates.push_back("/System/Library/Fonts/Supplemental/Arial.ttf");
    std::string loadedFontPath;
    for (const auto &p : fontCandidates) {
        if (font.openFromFile(p)) { fontLoaded = true; loadedFontPath = p; std::cout << "Loaded font: " << p << std::endl; break; }
        else {
            std::cout << "Failed to open font: " << p << std::endl;
        }
    }
    if (!fontLoaded) std::cout << "No usable font found; UI text will not render." << std::endl;
    auto fmt = [](float v)->std::string { char buf[32]; std::snprintf(buf, sizeof(buf), "%.1f", v); return std::string(buf); };

    // open projectile log file in executable directory
    std::ofstream projectileLog;
    try {
        std::string logPath = (exeDir / "projectile_log.txt").string();
        projectileLog.open(logPath, std::ios::out | std::ios::trunc);
        if (!projectileLog.is_open()) {
            std::cout << "Failed to open projectile log: " << logPath << std::endl;
        } else {
            projectileLog << "Projectile log started" << std::endl;
        }
    } catch (...) {
        std::cout << "Exception while opening projectile log file." << std::endl;
    }

    // build job system for builder robots
    std::vector<ConstructionJob> buildJobs;
    int nextJobId = 1;

    std::vector<Projectile> projectiles;
    std::vector<Explosion> explosions;
    std::vector<LaserBeam> laserBeams;

    std::vector<Unit> units;
    // start without preset units; spawn units from selected buildings

    auto canProjectileDamageUnit = [](int ownerType, int targetType)->bool {
        if (targetType == BOMBER_TYPE) {
            return ownerType == 1 || ownerType == ARTILLERY_TYPE;
        }
        return true;
    };

    auto applySplashDamage = [&](const sf::Vector2f &hitPos, int ownerFaction, int ownerType, float damage, float splashRadius, float splashDamage, int primaryUnitIdx, const std::string &label) {
        for (int ui2 = 0; ui2 < static_cast<int>(units.size()); ++ui2) {
            auto &u2 = units[ui2];
            if (u2.hp <= 0) continue;
            if (getTeam(u2.faction) == getTeam(ownerFaction)) continue;
            if (!canProjectileDamageUnit(ownerType, u2.type)) continue;
            if (ownerType == BOMBER_TYPE && u2.type == 1) continue; // 轰炸机不能轰炸无人机
            float d = std::hypot(u2.shape.getPosition().x - hitPos.x, u2.shape.getPosition().y - hitPos.y);
            if (d <= splashRadius) {
                bool isPrimary = (ui2 == primaryUnitIdx);
                int dmg = isPrimary ? (((ownerType == ARTILLERY_TYPE || ownerType == BOMBER_TYPE) && u2.type == 1) ? 200 : static_cast<int>(damage))
                                    : static_cast<int>(splashDamage);
                u2.hp -= dmg;
                if (u2.hp <= 0) { u2.hp = 0; u2.setSelected(false); u2.shape.setFillColor(sf::Color(80,80,80)); }
            }
        }
        std::string log = label + std::string(": owner=") + std::to_string(ownerFaction) + std::string(" radius=") + fmt(splashRadius) + std::string(" pos=(") + fmt(hitPos.x) + std::string(",") + fmt(hitPos.y) + std::string(")");
        std::cout << log << std::endl;
        if (projectileLog.is_open()) projectileLog << log << std::endl;
        explosions.emplace_back(hitPos, splashRadius);
    };

    auto findBomberBombPrimary = [&](const sf::Vector2f &hitPos, int ownerFaction)->int {
        int best = -1;
        float bestD = std::numeric_limits<float>::infinity();
        const float hitRadius = unitTypes[ARTILLERY_TYPE].splashRadius;
        for (int ui = 0; ui < static_cast<int>(units.size()); ++ui) {
            const auto &u = units[ui];
            if (u.hp <= 0) continue;
            if (getTeam(u.faction) == getTeam(ownerFaction)) continue;
            if (u.type == 1) continue; // 轰炸机不能轰炸无人机
            if (!canProjectileDamageUnit(BOMBER_TYPE, u.type)) continue;
            float d = std::hypot(u.shape.getPosition().x - hitPos.x, u.shape.getPosition().y - hitPos.y);
            if (d <= hitRadius && d < bestD) {
                bestD = d;
                best = ui;
            }
        }
        return best;
    };

    std::vector<Building> buildings;
    // F1=玩家(左中), F2=AI敌人(右中), F3=AI盟友(左上), F4=AI敌人(右下)
    buildings.emplace_back(sf::Vector2f(800.f, 2400.f));  buildings.back().faction = 1;
    buildings.emplace_back(sf::Vector2f(5600.f, 2400.f)); buildings.back().faction = 2;
    buildings.emplace_back(sf::Vector2f(800.f, 1000.f));  buildings.back().faction = 3;
    buildings.emplace_back(sf::Vector2f(5600.f, 3800.f)); buildings.back().faction = 4;
    std::vector<Squad> squads;

    // 每个阵营的信用点（资源系统）
    std::vector<float> factionCredits = {0.f, 500.f, 1000.f, 1000.f, 1000.f}; // idx 1-4, index 0 unused

    // 矿石节点：在地图上预先放置
    std::vector<OreNode> oreNodes;
    {
        // 左上方区域（玩家/盟友侧）
        oreNodes.emplace_back(sf::Vector2f(1200.f, 800.f));
        oreNodes.emplace_back(sf::Vector2f(1600.f, 1400.f));
        oreNodes.emplace_back(sf::Vector2f(600.f, 3200.f));
        oreNodes.emplace_back(sf::Vector2f(1800.f, 3600.f));
        // 桥附近
        oreNodes.emplace_back(sf::Vector2f(2900.f, 2200.f));
        oreNodes.emplace_back(sf::Vector2f(3500.f, 2600.f));
        // 右上方区域
        oreNodes.emplace_back(sf::Vector2f(4800.f, 800.f));
        oreNodes.emplace_back(sf::Vector2f(5200.f, 1400.f));
        // 右下方区域
        oreNodes.emplace_back(sf::Vector2f(5000.f, 3400.f));
        oreNodes.emplace_back(sf::Vector2f(5800.f, 4200.f));
        // 左下方
        oreNodes.emplace_back(sf::Vector2f(4000.f, 4000.f));
        oreNodes.emplace_back(sf::Vector2f(2200.f, 4200.f));
    }

    // 地图背景（重用 RectangleShape，绘制在世界视图下）
    sf::RectangleShape mapBg(sf::Vector2f(6400.f, 4800.f));
    mapBg.setFillColor(sf::Color(40, 120, 40));
    mapBg.setPosition(sf::Vector2f(0.f, 0.f));

    auto findUnitIndexById = [&](int id)->int{
        for (int i = 0; i < static_cast<int>(units.size()); ++i) if (units[i].id == id) return i;
        return -1;
    };

    auto assignToNearestSquad = [&](int unitId, const sf::Vector2f &pos){
        const float joinRadius = 140.f;
        int best = -1;
        float bestDist = 1e9f;
        for (int si = 0; si < static_cast<int>(squads.size()); ++si) {
            auto &sq = squads[si];
            if (sq.members.empty()) continue;
            int idx = findUnitIndexById(sq.members.front());
            if (idx < 0) continue;
            sf::Vector2f p = units[idx].shape.getPosition();
            float d = std::hypot(p.x - pos.x, p.y - pos.y);
            if (d < bestDist) { bestDist = d; best = si; }
        }
        if (best != -1 && bestDist <= joinRadius) {
            squads[best].members.push_back(unitId);
        } else {
            squads.emplace_back();
            squads.back().members.push_back(unitId);
        }
    };

    bool selecting = false;
    sf::Vector2i selectStart;
    sf::RectangleShape selectRect;
    selectRect.setFillColor(sf::Color(0, 0, 0, 0));
    selectRect.setOutlineThickness(1.f);
    selectRect.setOutlineColor(sf::Color(0, 200, 0));

    // 放置模式（用于手动选择建造位置，比如炮塔/采矿机）
    bool placementActive = false;
    int placementType = -1;
    std::vector<int> placementAssignedBuilders;
    int placementFaction = 1;
    const int PLACEMENT_MAX_CELLS = 3; // 最远 3 格

    // 地图与相机控制
    const float MAP_WIDTH = 6400.f;
    const float MAP_HEIGHT = 4800.f;
    bool panning = false; // left-drag panning (启用时按住 Space + 左键可拖动视图)
    sf::Vector2i panLast;
    float currentZoom = 1.f;
    const float minZoom = 0.4f;
    const float maxZoom = 2.5f;
    const float panelX = 8.f, panelY = 8.f, panelW = 220.f;
    const float btnH = 64.f, btnSpacing = 8.f;
    std::vector<int> buildMenuTypes;
    for (int type = 0; type < static_cast<int>(unitTypes.size()); ++type) {
        if (type != DRONE_TYPE) buildMenuTypes.push_back(type);
    }
    float buildPanelScroll = 0.f;
    auto maxBuildPanelScroll = [&]()->float {
        float contentH = static_cast<float>(buildMenuTypes.size()) * (btnH + btnSpacing);
        float visibleH = static_cast<float>(winH) - 16.f;
        return std::max(0.f, contentH - visibleH);
    };
    auto clampViewToMap = [&](sf::View &v){
        sf::Vector2f vsz = v.getSize();
        sf::Vector2f center = v.getCenter();
        float halfW = vsz.x * 0.5f;
        float halfH = vsz.y * 0.5f;
        float minCx = halfW;
        float maxCx = MAP_WIDTH - halfW;
        if (maxCx <= minCx) center.x = MAP_WIDTH * 0.5f;
        else center.x = std::clamp(center.x, minCx, maxCx);
        float minCy = halfH;
        float maxCy = MAP_HEIGHT - halfH;
        if (maxCy <= minCy) center.y = MAP_HEIGHT * 0.5f;
        else center.y = std::clamp(center.y, minCy, maxCy);
        v.setCenter(center);
    };

    // 重置游戏状态（回到初始单位/建筑）
    auto resetGame = [&]() {
        units.clear();
        buildings.clear();
        squads.clear();
        gNextUnitId = 1;
        factionCredits = {0.f, 500.f, 1000.f, 1000.f, 1000.f};
        // no initial units; buildings will produce units when selected
        buildings.emplace_back(sf::Vector2f(800.f, 2400.f));  buildings.back().faction = 1;
        buildings.emplace_back(sf::Vector2f(5600.f, 2400.f)); buildings.back().faction = 2;
        buildings.emplace_back(sf::Vector2f(800.f, 1000.f));  buildings.back().faction = 3;
        buildings.emplace_back(sf::Vector2f(5600.f, 3800.f)); buildings.back().faction = 4;
        for (auto &u : units) u.setSelected(false);
        for (auto &b : buildings) b.selected = false;
        // 重置矿石节点占用
        for (auto &on : oreNodes) on.occupyingFaction = 0;
        // reset view
        view = window.getDefaultView();
        selecting = false;
    };

    sf::Clock clock;
    float aiTimer = 0.f;
    // AI will wait this long after game start before acting
    float aiStartTimer = 0.f;
    const float AI_START_DELAY = 30.f;
    // game pause state
    bool paused = false;

    while (window.isOpen()) {
        float dt = clock.restart().asSeconds();
        while (auto event = window.pollEvent()) {
            if (event->is<sf::Event::Closed>()) window.close();

            if (event->is<sf::Event::MouseButtonPressed>()) {
                if (auto mb = event->getIf<sf::Event::MouseButtonPressed>()) {
                    if (mb->button == sf::Mouse::Button::Middle) {
                        // 中键按下开始平移视图
                        panning = true;
                        panLast = mb->position;
                        selecting = false;
                    } else if (mb->button == sf::Mouse::Button::Left) {
                        // 左键进入选择框起始点
                        selectStart = mb->position;
                        selecting = true;
                    }
                    if (mb->button == sf::Mouse::Button::Right) {
                        sf::Vector2i pixel = mb->position;
                        sf::Vector2f worldPos = window.mapPixelToCoords(pixel, view);
                        // gather selected units
                        std::vector<int> selIdx;
                        for (int i = 0; i < static_cast<int>(units.size()); ++i) if (units[i].selected) selIdx.push_back(i);
                        if (!selIdx.empty()) {
                            // compute formation positions (grid-like)
                            int N = static_cast<int>(selIdx.size());
                            int cols = static_cast<int>(std::ceil(std::sqrt(static_cast<float>(N))));
                            int rows = static_cast<int>(std::ceil(N / static_cast<float>(cols)));
                            float spacing = 36.f;
                            // sort units by distance to target so nearest units take nearest slots
                            std::vector<std::pair<float,int>> order;
                            for (int idx : selIdx) {
                                sf::Vector2f p = units[idx].shape.getPosition();
                                float d = std::hypot(p.x - worldPos.x, p.y - worldPos.y);
                                order.emplace_back(d, idx);
                            }
                            std::sort(order.begin(), order.end());
                            // generate formation offsets
                            std::vector<sf::Vector2f> targets;
                            targets.reserve(N);
                            for (int r = 0; r < rows; ++r) {
                                for (int c = 0; c < cols; ++c) {
                                    if (static_cast<int>(targets.size()) >= N) break;
                                    float offX = (c - (cols - 1) / 2.0f) * spacing;
                                    float offY = (r - (rows - 1) / 2.0f) * spacing;
                                    targets.emplace_back(worldPos + sf::Vector2f(offX, offY));
                                }
                            }
                            // assign paths for each ordered unit
                            const float cellSize = GRID_CELL_SIZE;
                            for (int i = 0; i < static_cast<int>(order.size()); ++i) {
                                int uidx = order[i].second;
                                // 跳过不可移动的建筑单位
                                if (isStaticStructureType(units[uidx].type)) continue;
                                sf::Vector2f dst = targets[i];
                                bool flyingUnit = (units[uidx].type == 1 || units[uidx].type == BOMBER_TYPE ||
                                                   units[uidx].type == DRONE_TYPE || units[uidx].type == MOTHERSHIP_TYPE);
                                if (units[uidx].type == BOMBER_TYPE) {
                                    units[uidx].bomberState = 0;
                                    units[uidx].bomberBombsLeft = 0;
                                    units[uidx].bomberBombTimer = 0.f;
                                }
                                auto pth = computePathAStar(units[uidx].shape.getPosition(), dst, buildings, cellSize, flyingUnit);
                                if (pth.empty()) {
                                    if (flyingUnit) {
                                        // flying units: allow direct movement over river
                                        units[uidx].path.clear();
                                        units[uidx].path.push_back(dst);
                                        units[uidx].pathIndex = 0;
                                    } else {
                                        // try route via bridge for ground units
                                        sf::Vector2f bridgeCenter(BRIDGE_RECT.position.x + BRIDGE_RECT.size.x * 0.5f,
                                                                 BRIDGE_RECT.position.y + BRIDGE_RECT.size.y * 0.5f);
                                        auto p1 = computePathAStar(units[uidx].shape.getPosition(), bridgeCenter, buildings, cellSize, false);
                                        auto p2 = computePathAStar(bridgeCenter, dst, buildings, cellSize, false);
                                        if (!p1.empty() && !p2.empty()) {
                                            std::vector<sf::Vector2f> combined = std::move(p1);
                                            combined.insert(combined.end(), p2.begin(), p2.end());
                                            units[uidx].path = std::move(combined);
                                            units[uidx].pathIndex = 0;
                                        } else {
                                            // no valid path found; stay put
                                            units[uidx].path.clear();
                                            units[uidx].pathIndex = 0;
                                        }
                                    }
                                } else {
                                    units[uidx].path = std::move(pth);
                                    units[uidx].pathIndex = 0;
                                }
                                units[uidx].moving = true;
                            }
                        }
                    }
                }
            }

            if (event->is<sf::Event::MouseButtonReleased>()) {
                if (auto mb = event->getIf<sf::Event::MouseButtonReleased>()) {
                    if (mb->button == sf::Mouse::Button::Middle) {
                        // 中键释放停止平移
                        panning = false;
                    }

                    if (mb->button == sf::Mouse::Button::Left) {
                        // 放置模式：拦截左键释放作为放置坐标选择
                        if (placementActive) {
                            sf::Vector2i pixel = mb->position;
                            sf::Vector2f worldPos = window.mapPixelToCoords(pixel, view);
                            bool valid = false;
                            if (!placementAssignedBuilders.empty()) {
                                int bid = placementAssignedBuilders.front();
                                int bidx = findUnitIndexById(bid);
                                if (bidx >= 0) {
                                    sf::Vector2f bp = units[bidx].shape.getPosition();
                                    float d = std::hypot(worldPos.x - bp.x, worldPos.y - bp.y);
                                    if (d <= static_cast<float>(PLACEMENT_MAX_CELLS) * GRID_CELL_SIZE) {
                                        // 额外检查：不能放置在建筑内部
                                        float placeR = (placementType >= 0 && placementType < static_cast<int>(unitTypes.size()))
                                                       ? unitTypes[placementType].radius : 12.f;
                                        bool insideBuilding = false;
                                        for (const auto &bld : buildings) {
                                            sf::FloatRect gb = bld.shape.getGlobalBounds();
                                            sf::FloatRect inflated(sf::Vector2f(gb.position.x - placeR, gb.position.y - placeR),
                                                                   sf::Vector2f(gb.size.x + 2.f * placeR, gb.size.y + 2.f * placeR));
                                            if (inflated.contains(worldPos)) { insideBuilding = true; break; }
                                        }
                                        // 采矿机：必须放置在矿石节点上（3格范围内）
                                        if (!insideBuilding && placementType == MINING_MACHINE_TYPE) {
                                            bool nearOre = false;
                                            for (const auto &on : oreNodes) {
                                                float od = std::hypot(worldPos.x - on.pos.x, worldPos.y - on.pos.y);
                                                if (od <= 3.f * GRID_CELL_SIZE) { nearOre = true; break; }
                                            }
                                            if (!nearOre) {
                                                std::cout << "Mining machine must be placed near an ore node.\n";
                                            } else {
                                                valid = true;
                                            }
                                        } else if (!insideBuilding) {
                                            valid = true;
                                        }
                                    }
                                }
                            }
                            if (valid) {
                                // 创建手动放置构建任务
                                ConstructionJob job;
                                job.id = nextJobId++;
                                job.type = placementType;
                                job.count = 1;
                                job.progress = 0.f;
                                job.assignedBuilders = placementAssignedBuilders;
                                job.manualPlacement = true;
                                job.placementPos = worldPos;
                                buildJobs.push_back(std::move(job));
                                // 指派建造机器人前往放置点
                                for (int bid : placementAssignedBuilders) {
                                    int uidx = findUnitIndexById(bid);
                                    if (uidx >= 0) {
                                        auto pth = computePathAStar(units[uidx].shape.getPosition(), worldPos, buildings, GRID_CELL_SIZE, units[uidx].type == 1);
                                        if (!pth.empty()) {
                                            units[uidx].path = std::move(pth);
                                            units[uidx].pathIndex = 0;
                                            units[uidx].moving = true;
                                        } else {
                                            // 若未找到路径，仍可让建造机器人直接待命
                                        }
                                    }
                                }
                                placementActive = false;
                                placementAssignedBuilders.clear();
                                placementType = -1;
                            } else {
                                std::cout << "Placement invalid: too far from builder\n";
                            }
                            continue; // 已处理此事件
                        }
                        if (panning) {
                            // 停止平移（如果在释放时仍处于平移状态）
                            panning = false;
                        } else if (selecting) {
                            selecting = false;
                            sf::Vector2i selectEnd = mb->position;
                            sf::Vector2i topLeftPixel{
                                std::min(selectStart.x, selectEnd.x),
                                std::min(selectStart.y, selectEnd.y)
                            };
                            sf::Vector2i sizePixel{
                                std::abs(selectEnd.x - selectStart.x),
                                std::abs(selectEnd.y - selectStart.y)
                            };

                            // 如果是小范围点击，则视为单击，优先检查左侧建造面板或建筑交互/选择
                            if (sizePixel.x <= 4 && sizePixel.y <= 4) {
                                sf::Vector2i pixelClick = selectEnd;
                                bool handled = false;
                                // 先处理屏幕左侧的固定建造面板（屏幕坐标）
                                if (pixelClick.x >= static_cast<int>(panelX) && pixelClick.x <= static_cast<int>(panelX + panelW) &&
                                    pixelClick.y >= static_cast<int>(panelY) && pixelClick.y <= static_cast<int>(panelY + static_cast<float>(winH) - 16.f)) {
                                    float listY = static_cast<float>(pixelClick.y) - panelY + buildPanelScroll;
                                    int menuRow = static_cast<int>(listY / (btnH + btnSpacing));
                                    float insideButtonY = listY - static_cast<float>(menuRow) * (btnH + btnSpacing);
                                    if (menuRow >= 0 && menuRow < static_cast<int>(buildMenuTypes.size()) && insideButtonY >= 0.f && insideButtonY <= btnH) {
                                            int idx = buildMenuTypes[menuRow];
                                            // 建造生产：需要扣除信用点
                                            int cost = unitTypes[idx].cost;
                                            // 有选中的建造机器人则分配给它们，否则将请求加入被选中建筑队列或全局队列
                                            std::vector<int> selBuilders;
                                            for (auto &u : units) if (u.selected && u.type == 0) selBuilders.push_back(u.id);
                                            if (!selBuilders.empty()) {
                                                // 从建造者阵营扣除信用点
                                                int builderFaction = 1;
                                                int bid = selBuilders.front();
                                                int bidx = findUnitIndexById(bid);
                                                if (bidx >= 0) builderFaction = units[bidx].faction;
                                                if (factionCredits[builderFaction] < static_cast<float>(cost)) {
                                                    std::cout << "Not enough credits: need " << cost << ", have " << factionCredits[builderFaction] << "\n";
                                                    handled = true;
                                                } else {
                                                    factionCredits[builderFaction] -= static_cast<float>(cost);
                                                    // 建筑单位进入手动放置模式（不会立刻加入构建队列）
                                                    if (isPlaceableStructureType(idx)) {
                                                        placementActive = true;
                                                        placementType = idx;
                                                        placementAssignedBuilders = selBuilders;
                                                        if (bidx >= 0) placementFaction = units[bidx].faction;
                                                    } else {
                                                        std::sort(selBuilders.begin(), selBuilders.end());
                                                        bool found = false;
                                                        for (auto &job : buildJobs) {
                                                            auto tmp = job.assignedBuilders;
                                                            std::sort(tmp.begin(), tmp.end());
                                                            if (job.type == idx && tmp == selBuilders) { job.count += 1; found = true; break; }
                                                        }
                                                        if (!found) {
                                                            ConstructionJob job;
                                                            job.id = nextJobId++;
                                                            job.type = idx;
                                                            job.count = 1;
                                                            job.progress = 0.f;
                                                            job.assignedBuilders = selBuilders;
                                                            buildJobs.push_back(std::move(job));
                                                        }
                                                    }
                                                }
                                            } else {
                                            // 没有选中的建造机器人，若有选中建筑则入该建筑队列，否则为全局队列
                                            if (isPlaceableStructureType(idx)) {
                                                std::cout << "Select builder robots to place this structure.\n";
                                                handled = true;
                                            } else {
                                                int selBuilding = -1;
                                                for (size_t bi = 0; bi < buildings.size(); ++bi) if (buildings[bi].selected) { selBuilding = static_cast<int>(bi); break; }
                                                // 扣除建筑阵营的信用点
                                                int buildFaction = 1;
                                                if (selBuilding >= 0) buildFaction = buildings[selBuilding].faction;
                                                if (factionCredits[buildFaction] < static_cast<float>(cost)) {
                                                    std::cout << "Not enough credits: need " << cost << ", have " << factionCredits[buildFaction] << "\n";
                                                    handled = true;
                                                } else {
                                                    factionCredits[buildFaction] -= static_cast<float>(cost);
                                                    if (selBuilding >= 0) {
                                                        buildings[selBuilding].buildQueue.push_back(idx);
                                                    } else if (!buildings.empty()) {
                                                        // 没有选中建筑，分配到视图中心最近的玩家建筑
                                                        sf::Vector2f center = view.getCenter();
                                                        int nearest = -1;
                                                        float bestD = std::numeric_limits<float>::infinity();
                                                        for (size_t bi = 0; bi < buildings.size(); ++bi) {
                                                            if (buildings[bi].faction != 1) continue;
                                                            float d = std::hypot(buildings[bi].shape.getPosition().x - center.x,
                                                                                 buildings[bi].shape.getPosition().y - center.y);
                                                            if (d < bestD) { bestD = d; nearest = static_cast<int>(bi); }
                                                        }
                                                        if (nearest >= 0) buildings[nearest].buildQueue.push_back(idx);
                                                    } else {
                                                        // 没有建筑可用，忽略请求
                                                    }
                                                }
                                            }
                                        }
                                        handled = true;
                                    }
                                }
                                if (!handled) {
                                    // small-map click handling (top-right)
                                    const float miniW = 200.f, miniH = 150.f, miniMargin = 8.f;
                                    float miniX = static_cast<float>(winW) - miniW - miniMargin;
                                    float miniY = miniMargin;
                                    if (pixelClick.x >= static_cast<int>(miniX) && pixelClick.x <= static_cast<int>(miniX + miniW) &&
                                        pixelClick.y >= static_cast<int>(miniY) && pixelClick.y <= static_cast<int>(miniY + miniH)) {
                                        // convert minimap pixel to world position and center view there
                                        float nx = (static_cast<float>(pixelClick.x) - miniX) / miniW * MAP_WIDTH;
                                        float ny = (static_cast<float>(pixelClick.y) - miniY) / miniH * MAP_HEIGHT;
                                        view.setCenter(sf::Vector2f(nx, ny));
                                        clampViewToMap(view);
                                        handled = true;
                                    }
                                }
                                if (!handled) {
                                    sf::Vector2f worldClick = window.mapPixelToCoords(selectEnd, view);
                                    // 检查是否点击到建筑的建造按钮（仅在建筑被选中时有效）或建筑本体
                                    for (size_t i = 0; i < buildings.size(); ++i) {
                                        auto &b = buildings[i];
                                        if (b.selected) {
                                            const float btnW = 140.f, btnH = 44.f;
                                            float totalW = btnW * static_cast<float>(unitTypes.size());
                                            sf::Vector2f baseTopLeft = b.shape.getPosition() - sf::Vector2f(totalW/2.f, b.shape.getSize().y/2.f + 26.f + btnH/2.f);
                                            for (size_t t = 0; t < unitTypes.size(); ++t) {
                                                if (static_cast<int>(t) == DRONE_TYPE) continue;
                                                sf::Vector2f btnTopLeft = baseTopLeft + sf::Vector2f(static_cast<float>(t) * btnW, 0.f);
                                                sf::FloatRect btnRect(btnTopLeft, sf::Vector2f(btnW, btnH));
                                                if (btnRect.contains(worldClick)) {
                                                    // 检查信用点
                                                    int cost = unitTypes[t].cost;
                                                    if (factionCredits[b.faction] < static_cast<float>(cost)) {
                                                        std::cout << "Not enough credits: need " << cost << ", have " << factionCredits[b.faction] << "\n";
                                                        handled = true;
                                                        break;
                                                    }
                                                    factionCredits[b.faction] -= static_cast<float>(cost);
                                                    // 将请求加入该建筑的队列（支持重复点击）
                                                    b.buildQueue.push_back(static_cast<int>(t));
                                                    b.buildProgress = 0.f;
                                                    handled = true;
                                                    break;
                                                }
                                            }
                                            if (handled) break;
                                        }
                                        // 点击建筑本体则选中建筑（仅玩家建筑可选中）
                                        if (b.faction == 1 && b.shape.getGlobalBounds().contains(worldClick)) {
                                            for (auto &bb : buildings) bb.selected = false;
                                            b.selected = true;
                                            for (auto &u : units) u.setSelected(false);
                                            handled = true;
                                            break;
                                        }
                                    }
                                    if (!handled) {
                                        // 没有点击到建筑，则检查单位单点选择
                                        bool unitFound = false;
                                        bool clickedOnAiUnit = false;
                                        for (auto &u : units) {
                                            if (u.shape.getGlobalBounds().contains(worldClick)) {
                                                if (u.faction != 1) {
                                                    // 点击到 AI 单位——忽略，不改变当前选择
                                                    clickedOnAiUnit = true;
                                                    break;
                                                }
                                                for (auto &uu : units) uu.setSelected(false);
                                                u.setSelected(true);
                                                // 取消建筑选择
                                                for (auto &b : buildings) b.selected = false;
                                                unitFound = true;
                                                break;
                                            }
                                        }
                                        if (!unitFound && !clickedOnAiUnit) {
                                            // 点击空白或不可选对象，取消所有玩家单位和建筑选择
                                            for (auto &u : units) if (u.faction == 1) u.setSelected(false);
                                            for (auto &b : buildings) b.selected = false;
                                        }
                                    }
                                }
                            } else {
                                // 矩形框选：选中与矩形相交的单位，取消建筑选择
                                sf::Vector2i bottomRightPixel = topLeftPixel + sizePixel;
                                sf::Vector2f topLeft = window.mapPixelToCoords(topLeftPixel, view);
                                sf::Vector2f bottomRight = window.mapPixelToCoords(bottomRightPixel, view);
                                sf::FloatRect worldRect(sf::Vector2f(std::min(topLeft.x, bottomRight.x), std::min(topLeft.y, bottomRight.y)),
                                                       sf::Vector2f(std::abs(bottomRight.x - topLeft.x), std::abs(bottomRight.y - topLeft.y)));
                                for (auto &u : units) {
                                    if (u.faction != 1) { u.setSelected(false); continue; }
                                    if (u.shape.getGlobalBounds().findIntersection(worldRect).has_value()) u.setSelected(true);
                                    else u.setSelected(false);
                                }
                                for (auto &b : buildings) b.selected = false;
                            }
                        }
                    }
                }
            }

            if (event->is<sf::Event::KeyPressed>()) {
                if (auto ke = event->getIf<sf::Event::KeyPressed>()) {
                    if (ke->code == sf::Keyboard::Key::Escape) {
                        if (placementActive) {
                            placementActive = false;
                            placementAssignedBuilders.clear();
                            placementType = -1;
                        } else {
                            window.close();
                        }
                    }
                    if (ke->code == sf::Keyboard::Key::Equal) view.zoom(0.9f);
                    if (ke->code == sf::Keyboard::Key::Hyphen) view.zoom(1.1f);
                    if (ke->code == sf::Keyboard::Key::P) {
                        paused = !paused;
                        if (paused) std::cout << "Game paused\n";
                        else std::cout << "Game resumed\n";
                        // reset clock so dt doesn't accumulate while paused
                        clock.restart();
                    }
                    if (ke->code == sf::Keyboard::Key::R) {
                        resetGame();
                    }
                }
            }
            if (event->is<sf::Event::MouseWheelScrolled>()) {
                if (auto wh = event->getIf<sf::Event::MouseWheelScrolled>()) {
                    float delta = wh->delta; // positive -> up
                    sf::Vector2i pixel = sf::Mouse::getPosition(window);
                    bool overBuildPanel = pixel.x >= static_cast<int>(panelX) && pixel.x <= static_cast<int>(panelX + panelW) &&
                                          pixel.y >= static_cast<int>(panelY) && pixel.y <= static_cast<int>(panelY + static_cast<float>(winH) - 16.f);
                    if (overBuildPanel) {
                        buildPanelScroll = std::clamp(buildPanelScroll - delta * (btnH + btnSpacing) * 0.55f, 0.f, maxBuildPanelScroll());
                        continue;
                    }
                    // 鼠标滚轮缩放，围绕光标位置缩放
                    float zoomFactor = (delta > 0) ? 0.9f : 1.1f;
                    float newZoom = currentZoom * zoomFactor;
                    if (newZoom < minZoom) zoomFactor = minZoom / currentZoom;
                    if (newZoom > maxZoom) zoomFactor = maxZoom / currentZoom;
                    // 缩放围绕鼠标屏幕位置
                    sf::Vector2f before = window.mapPixelToCoords(pixel, view);
                    view.zoom(zoomFactor);
                    currentZoom *= zoomFactor;
                    // 调整中心以让光标位置保持在相同世界坐标
                    sf::Vector2f after = window.mapPixelToCoords(pixel, view);
                    sf::Vector2f offset = before - after;
                    view.move(offset);
                    clampViewToMap(view);
                }
            }

            if (event->is<sf::Event::MouseMoved>()) {
                if (auto mm = event->getIf<sf::Event::MouseMoved>()) {
                    if (panning) {
                        sf::Vector2i now = mm->position;
                        // 将像素差转换为世界坐标差
                        sf::Vector2f worldA = window.mapPixelToCoords(panLast, view);
                        sf::Vector2f worldB = window.mapPixelToCoords(now, view);
                        sf::Vector2f wdiff = worldA - worldB;
                        view.move(wdiff);
                        panLast = now;
                        clampViewToMap(view);
                    }
                }
            }
        }

        // AI for all non-player factions: periodically queue production and command units
        if (!paused) {
            if (aiStartTimer < AI_START_DELAY) {
                aiStartTimer += dt;
            } else {
                aiTimer += dt;
                if (aiTimer >= 1.0f) {
                    aiTimer = 0.f;
                    // all non-player buildings auto-queue units
                    for (auto &b : buildings) {
                        if (b.faction == 1) continue; // 玩家自行管理队列
                        // Maintain a small queue for AI buildings so production continues reliably
                        const int aiTargetQueue = 2;
                        if (static_cast<int>(b.buildQueue.size()) < aiTargetQueue) {
                            int roll = rand() % 100;
                            int t = 0;
                            if (roll < 15) t = 0; // 偶尔出建造机器人
                            else if (roll < 45) t = 1;
                            else if (roll < 65) t = 2;
                            else if (roll < 72) t = ARTILLERY_TYPE;
                            else if (roll < 77) t = SNIPER_TRUCK_TYPE;
                            else if (roll < 84) t = ASSAULT_TANK_TYPE;
                            else if (roll < 90) t = MISSILE_TRUCK_TYPE;
                            else if (roll < 95) t = AA_TRUCK_TYPE;
                            else t = REPAIR_TRUCK_TYPE;
                            int cost = unitTypes[t].cost;
                            if (factionCredits[b.faction] >= static_cast<float>(cost)) {
                                factionCredits[b.faction] -= static_cast<float>(cost);
                                b.buildQueue.push_back(t);
                            }
                        } else {
                            // occasionally add extra units
                            if ((rand() % 100) < 10) {
                                int t = (rand() % 100 < 50) ? 1 : 2;
                                int cost = unitTypes[t].cost;
                                if (factionCredits[b.faction] >= static_cast<float>(cost)) {
                                    factionCredits[b.faction] -= static_cast<float>(cost);
                                    b.buildQueue.push_back(t);
                                }
                            }
                        }
                    }

                    // AI 建造采矿机：概率定期派遣建造机器人到最近的空闲矿石节点
                    for (auto &b : buildings) {
                        if (b.faction == 1) continue;
                        // 30%概率每AI周期
                        if ((rand() % 100) >= 30) continue;
                        int buildFaction = b.faction;
                        // 找空闲的矿石节点
                        OreNode *bestOre = nullptr;
                        float bestOD = std::numeric_limits<float>::infinity();
                        for (auto &on : oreNodes) {
                            if (on.occupyingFaction != 0 && getTeam(on.occupyingFaction) == getTeam(buildFaction)) continue; // 同队已有
                            float od = std::hypot(on.pos.x - b.shape.getPosition().x, on.pos.y - b.shape.getPosition().y);
                            if (od < bestOD) { bestOD = od; bestOre = &on; }
                        }
                        if (bestOre && factionCredits[buildFaction] >= static_cast<float>(unitTypes[MINING_MACHINE_TYPE].cost)) {
                            // 尝试找空闲建造机器人
                            int bestBid = -1;
                            float bestBD = std::numeric_limits<float>::infinity();
                            for (auto &u : units) {
                                if (u.faction != buildFaction) continue;
                                if (u.type != 0) continue;
                                if (u.hp <= 0) continue;
                                float bd = std::hypot(u.shape.getPosition().x - bestOre->pos.x, u.shape.getPosition().y - bestOre->pos.y);
                                if (bd < bestBD) { bestBD = bd; bestBid = u.id; }
                            }
                            if (bestBid >= 0) {
                                factionCredits[buildFaction] -= static_cast<float>(unitTypes[MINING_MACHINE_TYPE].cost);
                                ConstructionJob job;
                                job.id = nextJobId++;
                                job.type = MINING_MACHINE_TYPE;
                                job.count = 1;
                                job.progress = 0.f;
                                job.assignedBuilders = {bestBid};
                                job.manualPlacement = true;
                                job.placementPos = bestOre->pos;
                                buildJobs.push_back(std::move(job));
                                int uidx = findUnitIndexById(bestBid);
                                if (uidx >= 0) {
                                    auto pth = computePathAStar(units[uidx].shape.getPosition(), bestOre->pos, buildings, GRID_CELL_SIZE, false);
                                    if (!pth.empty()) {
                                        units[uidx].path = std::move(pth);
                                        units[uidx].pathIndex = 0;
                                        units[uidx].moving = true;
                                    }
                                }
                            }
                        }
                    }

                    // command all AI units to move toward nearest enemy unit/building
                    for (auto &u : units) {
                        if (u.faction == 1) continue; // 玩家自行控制
                        // AI 不应控制静态建筑/小型无人机移动；轰炸机由自己的自动轰炸状态机控制
                        if (isStaticStructureType(u.type) || u.type == BOMBER_TYPE || u.type == DRONE_TYPE) continue;
                        if (u.hp <= 0) continue;
                        if (u.moving) continue;
                        float bestD = 1e9f;
                        sf::Vector2f tgt;
                        bool found = false;
                        for (auto &oth : units) {
                            if (getTeam(oth.faction) == getTeam(u.faction)) continue;
                            if (oth.hp <= 0) continue;
                            float d = std::hypot(oth.shape.getPosition().x - u.shape.getPosition().x, oth.shape.getPosition().y - u.shape.getPosition().y);
                            if (d < bestD) { bestD = d; tgt = oth.shape.getPosition(); found = true; }
                        }
                        if (!found) {
                            for (auto &bb : buildings) {
                                if (getTeam(bb.faction) == getTeam(u.faction)) continue;
                                float d = std::hypot(bb.shape.getPosition().x - u.shape.getPosition().x, bb.shape.getPosition().y - u.shape.getPosition().y);
                                if (d < bestD) { bestD = d; tgt = bb.shape.getPosition(); found = true; }
                            }
                        }
                        if (!found) continue;
                        bool flyingUnit = (u.type == 1 || u.type == MOTHERSHIP_TYPE);
                        auto pth = computePathAStar(u.shape.getPosition(), tgt, buildings, GRID_CELL_SIZE, flyingUnit);
                        if (pth.empty()) {
                            if (flyingUnit) {
                                u.path.clear();
                                u.path.push_back(tgt);
                                u.pathIndex = 0;
                            } else {
                                sf::Vector2f bridgeCenter(BRIDGE_RECT.position.x + BRIDGE_RECT.size.x * 0.5f,
                                                         BRIDGE_RECT.position.y + BRIDGE_RECT.size.y * 0.5f);
                                auto p1 = computePathAStar(u.shape.getPosition(), bridgeCenter, buildings, GRID_CELL_SIZE, false);
                                auto p2 = computePathAStar(bridgeCenter, tgt, buildings, GRID_CELL_SIZE, false);
                                if (!p1.empty() && !p2.empty()) {
                                    std::vector<sf::Vector2f> combined = std::move(p1);
                                    combined.insert(combined.end(), p2.begin(), p2.end());
                                    u.path = std::move(combined);
                                    u.pathIndex = 0;
                                } else {
                                    u.path.clear();
                                    u.pathIndex = 0;
                                }
                            }
                        } else {
                            u.path = std::move(pth);
                            u.pathIndex = 0;
                        }
                        u.moving = true;
                    }
                }
            }
        }

        float camSpeed = 400.f * dt;
        if (sf::Keyboard::isKeyPressed(sf::Keyboard::Key::W)) view.move(sf::Vector2f(0.f, -camSpeed));
        if (sf::Keyboard::isKeyPressed(sf::Keyboard::Key::S)) view.move(sf::Vector2f(0.f, camSpeed));
        if (sf::Keyboard::isKeyPressed(sf::Keyboard::Key::A)) view.move(sf::Vector2f(-camSpeed, 0.f));
        if (sf::Keyboard::isKeyPressed(sf::Keyboard::Key::D)) view.move(sf::Vector2f(camSpeed, 0.f));

        for (auto &u : units) u.update(dt, units);

        // 采矿机：每隔一段时间产出信用点
        for (auto &u : units) {
            if (u.hp <= 0 || u.type != MINING_MACHINE_TYPE) continue;
            u.miningTimer += dt;
            if (u.miningTimer >= MINING_PRODUCTION_INTERVAL) {
                u.miningTimer -= MINING_PRODUCTION_INTERVAL;
                // 检查是否可以产出（采矿机附近必须有矿石节点，并且尚未被同阵营其他采矿机占据）
                if (u.attachedOreIdx < 0) {
                    // 首次：寻找最近的矿石节点并绑定
                    sf::Vector2f upos = u.shape.getPosition();
                    float bestD = 3.f * GRID_CELL_SIZE;
                    for (int oi = 0; oi < static_cast<int>(oreNodes.size()); ++oi) {
                        auto &on = oreNodes[oi];
                        if (on.occupyingFaction != 0 && on.occupyingFaction != u.faction) continue;
                        float od = std::hypot(upos.x - on.pos.x, upos.y - on.pos.y);
                        if (od < bestD) { bestD = od; u.attachedOreIdx = oi; }
                    }
                    if (u.attachedOreIdx >= 0) {
                        oreNodes[u.attachedOreIdx].occupyingFaction = u.faction;
                    }
                }
                if (u.attachedOreIdx >= 0 && u.attachedOreIdx < static_cast<int>(oreNodes.size())) {
                    auto &on = oreNodes[u.attachedOreIdx];
                    if (on.occupyingFaction == u.faction) {
                        factionCredits[u.faction] += MINING_MACHINE_PRODUCTION_RATE;
                        // 矿石节点变色指示所属阵营
                        if (u.faction == 1) on.shape.setFillColor(sf::Color(100, 160, 240));
                        else if (u.faction == 2) on.shape.setFillColor(sf::Color(220, 80, 80));
                        else if (u.faction == 3) on.shape.setFillColor(sf::Color(80, 200, 120));
                        else if (u.faction == 4) on.shape.setFillColor(sf::Color(240, 160, 40));
                    }
                }
            }
        }
        // 清理已死亡采矿机的矿石节点占用
        for (auto &on : oreNodes) {
            if (on.occupyingFaction == 0) continue;
            bool alive = false;
            for (const auto &u : units) {
                if (u.type == MINING_MACHINE_TYPE && u.faction == on.occupyingFaction && u.attachedOreIdx >= 0 &&
                    u.attachedOreIdx < static_cast<int>(oreNodes.size()) && &oreNodes[u.attachedOreIdx] == &on && u.hp > 0) {
                    alive = true;
                    break;
                }
            }
            if (!alive) {
                on.occupyingFaction = 0;
                on.shape.setFillColor(sf::Color(255, 215, 0)); // 恢复金色
            }
        }

        // 轰炸机：自动寻找30格内的非无人机敌人，投3发炮兵同款炮弹后返航
        for (auto &u : units) {
            if (u.hp <= 0 || u.type != BOMBER_TYPE) continue;
            sf::Vector2f pos = u.shape.getPosition();

            if (u.bomberState == 0) {
                if (u.moving) continue;
                Unit *best = nullptr;
                float bestD = std::numeric_limits<float>::infinity();
                for (auto &oth : units) {
                    if (oth.hp <= 0) continue;
                    if (oth.id == u.id) continue;
                    if (getTeam(oth.faction) == getTeam(u.faction)) continue;
                    if (oth.type == 1) continue; // 轰炸机不能轰炸无人机
                    if (!canProjectileDamageUnit(BOMBER_TYPE, oth.type)) continue;
                    sf::Vector2f tp = oth.shape.getPosition();
                    float d = std::hypot(tp.x - pos.x, tp.y - pos.y);
                    if (d <= BOMBER_SEARCH_RANGE && d < bestD) {
                        bestD = d;
                        best = &oth;
                    }
                }
                if (best) {
                    u.bomberTarget = best->shape.getPosition();
                    u.bomberBombsLeft = BOMBER_BOMB_COUNT;
                    u.bomberBombTimer = 0.f;
                    u.path.clear();
                    u.path.push_back(u.bomberTarget);
                    u.pathIndex = 0;
                    u.moving = true;
                    u.bomberState = 1;
                }
            } else if (u.bomberState == 1) {
                float d = std::hypot(pos.x - u.bomberTarget.x, pos.y - u.bomberTarget.y);
                if (!u.moving || d <= u.shape.getRadius() + 4.f) {
                    u.path.clear();
                    u.pathIndex = 0;
                    u.moving = false;
                    u.bomberBombsLeft = BOMBER_BOMB_COUNT;
                    u.bomberBombTimer = 0.f;
                    u.bomberState = 2;
                }
            } else if (u.bomberState == 2) {
                u.bomberBombTimer -= dt;
                if (u.bomberBombsLeft > 0 && u.bomberBombTimer <= 0.f) {
                    int primary = findBomberBombPrimary(u.bomberTarget, u.faction);
                    const auto &artillery = unitTypes[ARTILLERY_TYPE];
                    applySplashDamage(u.bomberTarget, u.faction, BOMBER_TYPE, static_cast<float>(artillery.projectileDamage), artillery.splashRadius, 10.f, primary, "Bomber bomb");
                    u.bomberBombsLeft -= 1;
                    u.bomberBombTimer = BOMBER_BOMB_INTERVAL;
                }
                if (u.bomberBombsLeft <= 0) {
                    u.path.clear();
                    u.path.push_back(u.bomberHome);
                    u.pathIndex = 0;
                    u.moving = true;
                    u.bomberState = 3;
                }
            } else if (u.bomberState == 3) {
                float d = std::hypot(pos.x - u.bomberHome.x, pos.y - u.bomberHome.y);
                if (!u.moving || d <= u.shape.getRadius() + 4.f) {
                    u.path.clear();
                    u.pathIndex = 0;
                    u.moving = false;
                    u.bomberBombTimer = 0.f;
                    u.bomberState = 0;
                }
            }
        }

        // 建造机器人任务处理：由选中的建造机器人执行的构建任务
        for (auto it = buildJobs.begin(); it != buildJobs.end(); ) {
            auto &job = *it;
            int aliveBuilders = 0;
            std::vector<sf::Vector2f> builderPositions;
            for (int uid : job.assignedBuilders) {
                // find unit index by id
                int idx = -1;
                for (size_t k = 0; k < units.size(); ++k) if (units[k].id == uid) { idx = static_cast<int>(k); break; }
                if (idx >= 0 && units[idx].type == 0) {
                    aliveBuilders++;
                    builderPositions.push_back(units[idx].shape.getPosition());
                }
            }
            if (aliveBuilders == 0) {
                ++it; // wait until builders available
                continue;
            }
            // accumulate real elapsed seconds
            job.progress += dt;
            float bt = unitTypes[job.type].buildTime;
            // effective build time scales with number of builders but has a floor of 0.5s
            float effectiveTime = bt;
            if (aliveBuilders > 0) effectiveTime = std::max(bt / static_cast<float>(aliveBuilders), 0.5f);
            while (job.count > 0 && job.progress >= effectiveTime) {
                // spawn position: 若为手动放置，则使用 job.placementPos；否则在建造者附近生成
                sf::Vector2f spawnPos(0.f, 0.f);
                if (job.manualPlacement) {
                    spawnPos = job.placementPos;
                } else {
                    for (auto &p : builderPositions) spawnPos += p;
                    spawnPos /= static_cast<float>(builderPositions.size());
                    spawnPos += sf::Vector2f(10.f * (static_cast<float>(rand() % 3) - 1.f), 0.f);
                }
                // spawn built units with the faction of the builders if available (use first builder's faction),
                // otherwise default to faction 1
                int spawnFaction = 1;
                if (!job.assignedBuilders.empty()) {
                    int bid = job.assignedBuilders.front();
                    for (auto &uu : units) if (uu.id == bid) { spawnFaction = uu.faction; break; }
                }
                units.emplace_back(spawnPos, job.type, spawnFaction);
                assignToNearestSquad(units.back().id, spawnPos);
                job.progress -= effectiveTime;
                job.count -= 1;
            }
            if (job.count <= 0) it = buildJobs.erase(it);
            else ++it;
        }

        // 建筑生产逻辑：仅响应建筑的队列请求，取消无指令自动产兵
        for (auto &b : buildings) {
            if (!b.buildQueue.empty()) {
                int t = b.buildQueue.front();
                b.buildProgress += dt;
                float buildTime = unitTypes[t].buildTime;
                if (b.buildProgress >= buildTime) {
                    sf::Vector2f spawnPos = b.shape.getPosition() + sf::Vector2f(b.shape.getSize().x / 2.f + 18.f, 0.f);
                    // spawn unit with the building's faction
                    units.emplace_back(spawnPos, t, b.faction);
                    assignToNearestSquad(units.back().id, spawnPos);
                    b.buildQueue.erase(b.buildQueue.begin());
                    b.buildProgress = 0.f;
                }
            }
        }

        // Units attack nearest enemy unit if in range (no AI: units auto-shoot enemies)
        for (auto &u : units) {
            if (u.hp <= 0) continue;
            int t = u.type;
            if (t <= 0 || t >= static_cast<int>(unitTypes.size())) continue;
            const auto &tpl = unitTypes[t];
            if (tpl.projectileDamage <= 0 || tpl.attackCooldown <= 0.f) continue;
            u.attackTimer += dt;
            sf::Vector2f pos = u.shape.getPosition();
            Unit *best = nullptr;
            float bestD = std::numeric_limits<float>::infinity();
            std::vector<std::pair<float, int>> missileTargets;
            for (int oi = 0; oi < static_cast<int>(units.size()); ++oi) {
                auto &oth = units[oi];
                if (oth.hp <= 0) continue;
                if (oth.id == u.id) continue;
                if (getTeam(oth.faction) == getTeam(u.faction)) continue; // only target enemies
                if (!canProjectileDamageUnit(t, oth.type)) continue;
                sf::Vector2f tp = oth.shape.getPosition();
                float d = std::hypot(tp.x - pos.x, tp.y - pos.y);
                if (t == MISSILE_TRUCK_TYPE && d < tpl.attackRange) missileTargets.emplace_back(d, oi);
                if (d < bestD) { bestD = d; best = &oth; }
            }
            if (t == MISSILE_TRUCK_TYPE) {
                std::sort(missileTargets.begin(), missileTargets.end(), [](const auto &a, const auto &b){ return a.first < b.first; });
                if (static_cast<int>(missileTargets.size()) > MISSILE_TRUCK_TARGET_POOL_COUNT) {
                    missileTargets.resize(MISSILE_TRUCK_TARGET_POOL_COUNT);
                }
            }
            if (!best) continue;
            bool canFire = (t == MISSILE_TRUCK_TYPE) ? !missileTargets.empty() : (bestD <= tpl.attackRange);
            if (canFire && u.attackTimer >= tpl.attackCooldown) {
                sf::Vector2f tgt = (t == MISSILE_TRUCK_TYPE) ? units[missileTargets.front().second].shape.getPosition() : best->shape.getPosition();
                float dx = tgt.x - pos.x;
                float dy = tgt.y - pos.y;
                float dist = std::hypot(dx, dy);
                sf::Vector2f dir = (dist > 0.f) ? sf::Vector2f(dx / dist, dy / dist) : sf::Vector2f(1.f, 0.f);
                if (t == MISSILE_TRUCK_TYPE) {
                    sf::Vector2f perp(-dir.y, dir.x);
                    for (int mi = 0; mi < MISSILE_TRUCK_VOLLEY_COUNT; ++mi) {
                        int targetIdx = missileTargets[mi % missileTargets.size()].second;
                        sf::Vector2f missileTarget = units[targetIdx].shape.getPosition();
                        float side = (mi % 2 == 0) ? -(u.shape.getRadius() + 5.f) : (u.shape.getRadius() + 5.f);
                        float rear = -u.shape.getRadius() * 0.45f;
                        float forwardStagger = static_cast<float>(mi % 3) * 2.f;
                        sf::Vector2f missileSpawn = pos + dir * (rear + forwardStagger) + perp * side;
                        sf::Vector2f mdir = missileTarget - missileSpawn;
                        float mdist = std::hypot(mdir.x, mdir.y);
                        if (mdist > 0.f) mdir /= mdist;
                        else mdir = dir;
                        projectiles.emplace_back(missileSpawn, mdir * tpl.projectileSpeed, static_cast<float>(tpl.projectileDamage), 4.f, sf::Color(255, 90, 70));
                        projectiles.back().ownerFaction = u.faction;
                        projectiles.back().ownerType = u.type;
                        projectiles.back().ownerUnitId = u.id;
                        projectiles.back().launchPos = missileSpawn;
                        projectiles.back().splashRadius = tpl.splashRadius;
                        projectiles.back().splashDamage = MISSILE_TRUCK_SPLASH_DAMAGE;
                        projectiles.back().homingTargetId = units[targetIdx].id;
                    }
                } else {
                    sf::Vector2f spawnPos = pos + dir * (u.shape.getRadius() + 4.f);
                    sf::Vector2f vel = dir * tpl.projectileSpeed;
                    float pr = (t == 1) ? 3.f : ((t == ARTILLERY_TYPE || t == MISSILE_SILO_TYPE) ? 7.f : 5.f);
                    sf::Color pc = (t == 1) ? sf::Color(200,200,255)
                                  : ((t == ARTILLERY_TYPE || t == MISSILE_SILO_TYPE) ? sf::Color(255,180,50)
                                  : (t == SNIPER_TRUCK_TYPE ? sf::Color(255, 255, 160)
                                  : (t == ASSAULT_TANK_TYPE ? sf::Color(120, 180, 255)
                                  : (t == MACHINE_GUN_TOWER_TYPE ? sf::Color(240, 240, 210)
                                  : (t == LASER_TOWER_TYPE ? sf::Color(255, 80, 220) : sf::Color(200,255,150))))));
                    projectiles.emplace_back(spawnPos, vel, static_cast<float>(tpl.projectileDamage), pr, pc);
                    projectiles.back().ownerFaction = u.faction;
                    projectiles.back().ownerType = u.type;
                    projectiles.back().splashRadius = tpl.splashRadius;
                }
                u.attackTimer = 0.f;
            }
        }

        // 建造机器人治疗：附近(4格内)友方单位每0.5秒回1血，不可叠加
        {
            const float HEAL_RANGE = 4.f * GRID_CELL_SIZE;
            const float HEAL_INTERVAL = 0.5f;
            for (auto &u : units) {
                if (u.hp <= 0) continue;
                // 检查是否有同阵营建造机器人在治疗范围内
                sf::Vector2f upos = u.shape.getPosition();
                bool inRange = false;
                for (const auto &b : units) {
                    if (b.hp <= 0) continue;
                    if (b.id == u.id) continue;
                    if (b.type != 0) continue;               // 只有建造机器人
                    if (b.faction != u.faction) continue;    // 只治疗同阵营
                    sf::Vector2f bp = b.shape.getPosition();
                    float d = std::hypot(bp.x - upos.x, bp.y - upos.y);
                    if (d <= HEAL_RANGE) { inRange = true; break; }
                }
                if (inRange) {
                    u.healTimer += dt;
                    if (u.healTimer >= HEAL_INTERVAL) {
                        u.healTimer -= HEAL_INTERVAL;
                        int maxHp = unitTypes[u.type].hp;
                        if (u.hp < maxHp) u.hp = std::min(u.hp + 1, maxHp);
                    }
                } else {
                    u.healTimer = 0.f;
                }
            }
        }

        // 维修车：范围维修友方单位
        for (auto &u : units) {
            if (u.hp <= 0) continue;
            sf::Vector2f upos = u.shape.getPosition();
            int repairAmount = 0;
            for (const auto &r : units) {
                if (r.hp <= 0) continue;
                if (r.id == u.id) continue;
                if (r.type != REPAIR_TRUCK_TYPE && r.type != REPAIR_STATION_TYPE) continue;
                if (r.faction != u.faction) continue;
                sf::Vector2f rp = r.shape.getPosition();
                float d = std::hypot(rp.x - upos.x, rp.y - upos.y);
                float range = (r.type == REPAIR_STATION_TYPE) ? REPAIR_STATION_HEAL_RANGE : REPAIR_TRUCK_HEAL_RANGE;
                if (d <= range) {
                    int amount = (r.type == REPAIR_STATION_TYPE) ? REPAIR_STATION_HEAL_AMOUNT : REPAIR_TRUCK_HEAL_AMOUNT;
                    repairAmount = std::max(repairAmount, amount);
                }
            }
            if (repairAmount > 0) {
                u.healTimer += dt;
                if (u.healTimer >= REPAIR_TRUCK_HEAL_INTERVAL) {
                    u.healTimer -= REPAIR_TRUCK_HEAL_INTERVAL;
                    int maxHp = unitTypes[u.type].hp;
                    if (u.hp < maxHp) u.hp = std::min(u.hp + repairAmount, maxHp);
                }
            }
        }

        // 防空车：每5秒用激光击落最多50枚敌方非炮兵炮弹
        for (auto &u : units) {
            if (u.hp <= 0 || u.type != AA_TRUCK_TYPE) continue;
            u.attackTimer += dt;
            if (u.attackTimer < unitTypes[AA_TRUCK_TYPE].attackCooldown) continue;

            sf::Vector2f aaPos = u.shape.getPosition();
            std::vector<std::pair<float, int>> targets;
            for (int pi = 0; pi < static_cast<int>(projectiles.size()); ++pi) {
                const auto &p = projectiles[pi];
                if (!p.alive) continue;
                if (p.ownerType == ARTILLERY_TYPE) continue; // 无法击落炮兵炮弹
                if (getTeam(p.ownerFaction) == getTeam(u.faction)) continue;
                sf::Vector2f pp = p.shape.getPosition();
                float d = std::hypot(pp.x - aaPos.x, pp.y - aaPos.y);
                if (d <= AA_TRUCK_INTERCEPT_RANGE) targets.emplace_back(d, pi);
            }
            if (targets.empty()) continue;

            std::sort(targets.begin(), targets.end(), [](const auto &a, const auto &b){ return a.first < b.first; });
            int shotCount = std::min(AA_TRUCK_INTERCEPT_COUNT, static_cast<int>(targets.size()));
            for (int i = 0; i < shotCount; ++i) {
                Projectile &p = projectiles[targets[i].second];
                if (!p.alive) continue;
                sf::Vector2f hitPos = p.shape.getPosition();
                laserBeams.emplace_back(aaPos, hitPos);
                p.alive = false;
            }
            u.attackTimer = 0.f;
        }

        struct PendingDroneSpawn {
            sf::Vector2f pos;
            int faction;
            int parentMothershipId;
        };
        std::vector<PendingDroneSpawn> pendingDroneSpawns;

        // 母舰：自动回血 + 补充小型无人机 + 发射导弹
        for (auto &u : units) {
            if (u.hp <= 0 || u.type != MOTHERSHIP_TYPE) continue;
            // a) 自我修复：每秒5点 HP
            u.regenTimer += dt;
            while (u.regenTimer >= 0.2f) {
                u.regenTimer -= 0.2f;
                int maxHp = unitTypes[MOTHERSHIP_TYPE].hp;
                if (u.hp < maxHp) {
                    u.hp = std::min(u.hp + 1, maxHp);
                }
            }
            // b) 每5秒检查一次，仅补足到每艘母舰最多10架
            u.droneTimer += dt;
            if (u.droneTimer >= 5.0f) {
                u.droneTimer -= 5.0f;
                int activeDrones = 0;
                for (const auto &candidate : units) {
                    if (candidate.hp > 0 && candidate.type == DRONE_TYPE && candidate.parentMothershipId == u.id) {
                        activeDrones++;
                    }
                }
                int spawnCount = std::max(0, MOTHERSHIP_DRONE_CAP - activeDrones);
                sf::Vector2f motherPos = u.shape.getPosition();
                for (int i = 0; i < spawnCount; ++i) {
                    int slot = activeDrones + i;
                    float angle = (slot / static_cast<float>(MOTHERSHIP_DRONE_CAP)) * 2.f * 3.14159265f;
                    sf::Vector2f spawnPos = motherPos + sf::Vector2f(std::cos(angle) * MOTHERSHIP_DRONE_FOLLOW_RADIUS,
                                                                    std::sin(angle) * MOTHERSHIP_DRONE_FOLLOW_RADIUS);
                    pendingDroneSpawns.push_back({spawnPos, u.faction, u.id});
                }
                if (spawnCount > 0) {
                    std::cout << "Mothership replenished " << spawnCount << " drones at pos=("
                              << fmt(motherPos.x) << "," << fmt(motherPos.y) << ")\n";
                }
            }
            // c) 发射导弹：attackCooldown控制频率（0.2s，每秒5发）
            u.attackTimer += dt;
            const UnitType &mt = unitTypes[MOTHERSHIP_TYPE];
            while (u.attackTimer >= mt.attackCooldown) {
                u.attackTimer -= mt.attackCooldown;
                // 寻找范围内最近的敌方单位
                int bestTarget = -1;
                float bestDist = mt.attackRange;
                sf::Vector2f msPos = u.shape.getPosition();
                for (int ti = 0; ti < static_cast<int>(units.size()); ++ti) {
                    const auto &tgt = units[ti];
                    if (tgt.hp <= 0) continue;
                    if (getTeam(tgt.faction) == getTeam(u.faction)) continue;
                    if (!canProjectileDamageUnit(MOTHERSHIP_TYPE, tgt.type)) continue;
                    float d = std::hypot(tgt.shape.getPosition().x - msPos.x, tgt.shape.getPosition().y - msPos.y);
                    if (d < bestDist) { bestDist = d; bestTarget = ti; }
                }
                if (bestTarget >= 0) {
                    sf::Vector2f tgtPos = units[bestTarget].shape.getPosition();
                    sf::Vector2f dir = tgtPos - msPos;
                    float len = std::hypot(dir.x, dir.y);
                    if (len > 1e-4f) dir /= len;
                    float mdamage = static_cast<float>(mt.projectileDamage);
                    float mradius = mt.splashRadius;
                    projectiles.emplace_back(msPos, dir * mt.projectileSpeed, mdamage, 4.f, sf::Color(180, 100, 255));
                    projectiles.back().ownerFaction = u.faction;
                    projectiles.back().ownerType = MOTHERSHIP_TYPE;
                    projectiles.back().splashRadius = mradius;
                    projectiles.back().splashDamage = 0.f;
                    projectiles.back().ownerUnitId = u.id;
                }
            }
        }

        for (const auto &spawn : pendingDroneSpawns) {
            units.emplace_back(spawn.pos, DRONE_TYPE, spawn.faction);
            units.back().droneTargetId = -1;
            units.back().parentMothershipId = spawn.parentMothershipId;
        }

        // 小型无人机：跟随所属母舰并攻击附近敌方单位，死亡时爆炸
        const float DRONE_EXPLOSION_DAMAGE = 5.f;
        const float DRONE_EXPLOSION_RADIUS = 1.0f * GRID_CELL_SIZE;
        for (auto &u : units) {
            if (u.hp <= 0 || u.type != DRONE_TYPE) continue;
            sf::Vector2f dronePos = u.shape.getPosition();
            const UnitType &droneTpl = unitTypes[DRONE_TYPE];

            int motherIdx = findUnitIndexById(u.parentMothershipId);
            bool motherValid = motherIdx >= 0 && units[motherIdx].hp > 0 &&
                               units[motherIdx].type == MOTHERSHIP_TYPE &&
                               units[motherIdx].faction == u.faction;
            if (!motherValid) {
                u.path.clear();
                u.pathIndex = 0;
                u.moving = false;
                u.droneTargetId = -1;
                continue;
            }

            sf::Vector2f motherPos = units[motherIdx].shape.getPosition();
            u.droneMissionTimer += dt;
            if (u.droneMissionState == 0 && u.droneMissionTimer >= MOTHERSHIP_DRONE_WAIT_TIME) {
                u.droneMissionState = 1;
                u.droneMissionTimer = 0.f;
            } else if (u.droneMissionState == 1 && u.droneMissionTimer >= MOTHERSHIP_DRONE_SORTIE_TIME) {
                u.droneMissionState = 0;
                u.droneMissionTimer = 0.f;
                u.droneTargetId = -1;
            }

            if (u.droneMissionState == 0) {
                int slot = std::abs(u.id) % MOTHERSHIP_DRONE_CAP;
                float angle = (slot / static_cast<float>(MOTHERSHIP_DRONE_CAP)) * 2.f * 3.14159265f;
                sf::Vector2f followPos = motherPos + sf::Vector2f(std::cos(angle) * MOTHERSHIP_DRONE_FOLLOW_RADIUS,
                                                                 std::sin(angle) * MOTHERSHIP_DRONE_FOLLOW_RADIUS);
                float followDist = std::hypot(followPos.x - dronePos.x, followPos.y - dronePos.y);
                if (followDist > 8.f) {
                    u.path.clear();
                    u.path.push_back(followPos);
                    u.pathIndex = 0;
                    u.moving = true;
                } else {
                    u.path.clear();
                    u.pathIndex = 0;
                    u.moving = false;
                }
            } else {
                int bestTarget = -1;
                float bestDist = std::numeric_limits<float>::infinity();
                for (int ti = 0; ti < static_cast<int>(units.size()); ++ti) {
                    const auto &tgt = units[ti];
                    if (tgt.hp <= 0) continue;
                    if (getTeam(tgt.faction) == getTeam(u.faction)) continue;
                    if (!canProjectileDamageUnit(DRONE_TYPE, tgt.type)) continue;
                    float fromMother = std::hypot(tgt.shape.getPosition().x - motherPos.x,
                                                  tgt.shape.getPosition().y - motherPos.y);
                    float fromDrone = std::hypot(tgt.shape.getPosition().x - dronePos.x,
                                                 tgt.shape.getPosition().y - dronePos.y);
                    if (fromMother <= MOTHERSHIP_DRONE_SEARCH_RANGE && fromDrone < bestDist) {
                        bestDist = fromDrone;
                        bestTarget = ti;
                    }
                }
                if (bestTarget >= 0) {
                    u.droneTargetId = units[bestTarget].id;
                    sf::Vector2f targetPos = units[bestTarget].shape.getPosition();
                    float d = std::hypot(targetPos.x - dronePos.x, targetPos.y - dronePos.y);
                    u.path.clear();
                    u.path.push_back(targetPos);
                    u.pathIndex = 0;
                    u.moving = true;
                    if (d <= droneTpl.attackRange) {
                        u.attackTimer += dt;
                        sf::Vector2f dir = targetPos - dronePos;
                        float dlen = std::hypot(dir.x, dir.y);
                        if (dlen > 1e-4f) dir /= dlen;
                        while (u.attackTimer >= droneTpl.attackCooldown) {
                            u.attackTimer -= droneTpl.attackCooldown;
                            projectiles.emplace_back(dronePos, dir * droneTpl.projectileSpeed,
                                                     static_cast<float>(droneTpl.projectileDamage), 3.f,
                                                     sf::Color(200, 180, 255));
                            projectiles.back().ownerFaction = u.faction;
                            projectiles.back().ownerType = DRONE_TYPE;
                            projectiles.back().splashRadius = droneTpl.splashRadius;
                            projectiles.back().ownerUnitId = u.id;
                        }
                    }
                } else {
                    u.droneTargetId = -1;
                    u.path.clear();
                    u.pathIndex = 0;
                    u.moving = false;
                }
            }
        }

        // 小型无人机死亡爆炸（在remove dead units前处理）
        for (auto &u : units) {
            if (u.hp <= 0 && u.type == DRONE_TYPE) {
                sf::Vector2f deathPos = u.shape.getPosition();
                applySplashDamage(deathPos, u.faction, DRONE_TYPE, 0, DRONE_EXPLOSION_RADIUS, DRONE_EXPLOSION_DAMAGE, -1, "Drone death explosion");
                // 添加视觉效果
                explosions.emplace_back(deathPos, 12.f, 0.5f);
                std::cout << "Drone death explosion at pos=(" << fmt(deathPos.x) << "," << fmt(deathPos.y) << ")\n";
            }
        }

        // update projectiles using segment-first collision checks (units/buildings)
        for (auto &p : projectiles) {
            if (!p.alive) continue;
            p.flightTime += dt;
            if (p.ownerType == MISSILE_TRUCK_TYPE) {
                int launcherIdx = findUnitIndexById(p.ownerUnitId);
                sf::Vector2f launcherPos = (launcherIdx >= 0) ? units[launcherIdx].shape.getPosition() : p.launchPos;
                sf::Vector2f missilePos = p.shape.getPosition();
                float launcherDist = std::hypot(missilePos.x - launcherPos.x, missilePos.y - launcherPos.y);
                if (p.flightTime >= MISSILE_MAX_FLIGHT_TIME || launcherDist > MISSILE_MAX_LAUNCHER_DISTANCE) {
                    applySplashDamage(missilePos, p.ownerFaction, p.ownerType, p.damage, p.splashRadius, p.splashDamage, -1, "Missile self destruct");
                    p.alive = false;
                    continue;
                }
                int targetIdx = findUnitIndexById(p.homingTargetId);
                bool targetValid = targetIdx >= 0 &&
                                   units[targetIdx].hp > 0 &&
                                   getTeam(units[targetIdx].faction) != getTeam(p.ownerFaction) &&
                                   canProjectileDamageUnit(p.ownerType, units[targetIdx].type);
                if (targetValid) {
                    sf::Vector2f toTarget = units[targetIdx].shape.getPosition() - p.shape.getPosition();
                    float d = std::hypot(toTarget.x, toTarget.y);
                    float speed = std::hypot(p.vel.x, p.vel.y);
                    if (d > 1e-4f && speed > 1e-4f) {
                        p.vel = toTarget / d * speed;
                    }
                }
            }
            sf::Vector2f start = p.shape.getPosition();
            sf::Vector2f end = start + p.vel * dt;

            float bestT = std::numeric_limits<float>::infinity();
            int hitUnitIdx = -1;
            int hitBuildingIdx = -1;

            float projR = p.shape.getRadius();

            // check units (circle) intersections
            for (int ui = 0; ui < static_cast<int>(units.size()); ++ui) {
                auto &u2 = units[ui];
                if (u2.hp <= 0) continue;
                if (getTeam(u2.faction) == getTeam(p.ownerFaction)) continue;
                if (!canProjectileDamageUnit(p.ownerType, u2.type)) continue;
                float t;
                float r = u2.shape.getRadius() + projR;
                if (segmentCircleIntersectT(start, end, u2.shape.getPosition(), r, t)) {
                    if (t < bestT) {
                        bestT = t;
                        hitUnitIdx = ui;
                        hitBuildingIdx = -1;
                    }
                }
            }

            // check buildings (inflated by projectile radius); artillery (splash) shells pass through buildings
            if (p.splashRadius <= 0.f) {
                for (int bi = 0; bi < static_cast<int>(buildings.size()); ++bi) {
                    auto &b = buildings[bi];
                    if (b.hp <= 0) continue;
                    if (getTeam(b.faction) == getTeam(p.ownerFaction)) continue;
                    float t;
                    sf::FloatRect gb = b.shape.getGlobalBounds();
                    sf::FloatRect infl(sf::Vector2f(gb.position.x - projR, gb.position.y - projR), sf::Vector2f(gb.size.x + 2.f * projR, gb.size.y + 2.f * projR));
                    if (segmentRectIntersectionT(start, end, infl, t)) {
                        if (t < bestT) {
                            bestT = t;
                            hitUnitIdx = -1;
                            hitBuildingIdx = bi;
                        }
                    }
                }
            }

            if (hitUnitIdx != -1 || hitBuildingIdx != -1) {
                // compute hit position along segment
                float t = bestT;
                if (t < 0.f) t = 0.f;
                if (t > 1.f) t = 1.f;
                sf::Vector2f hitPos(start.x + (end.x - start.x) * t, start.y + (end.y - start.y) * t);
                p.shape.setPosition(hitPos);

                if (p.splashRadius > 0.f) {
                    // 范围伤害：直接命中单位=p.damage，周围单位使用弹丸自己的 splashDamage；基地免疫
                    std::string splashLabel = (p.ownerType == MISSILE_TRUCK_TYPE) ? "Missile splash" : "Artillery splash";
                    applySplashDamage(hitPos, p.ownerFaction, p.ownerType, p.damage, p.splashRadius, p.splashDamage, hitUnitIdx, splashLabel);
                } else if (hitUnitIdx != -1) {
                    auto &u2 = units[hitUnitIdx];
                    u2.hp -= static_cast<int>(p.damage);
                    std::string log = std::string("Projectile hit unit: owner=") + std::to_string(p.ownerFaction) + std::string(" unitId=") + std::to_string(u2.id) + std::string(" newHp=") + std::to_string(u2.hp) + std::string(" pos=(") + fmt(hitPos.x) + std::string(",") + fmt(hitPos.y) + std::string(")");
                    std::cout << log << std::endl;
                    if (projectileLog.is_open()) projectileLog << log << std::endl;
                    if (u2.hp <= 0) { u2.hp = 0; u2.setSelected(false); u2.shape.setFillColor(sf::Color(80,80,80)); }
                } else if (hitBuildingIdx != -1) {
                    auto &b = buildings[hitBuildingIdx];
                    b.hp -= static_cast<int>(p.damage);
                    std::string log = std::string("Projectile hit building: owner=") + std::to_string(p.ownerFaction) + std::string(" buildingId=") + std::to_string(b.id) + std::string(" buildingFaction=") + std::to_string(b.faction) + std::string(" newHp=") + std::to_string(b.hp) + std::string(" pos=(") + fmt(b.shape.getPosition().x) + std::string(",") + fmt(b.shape.getPosition().y) + std::string(")");
                    std::cout << log << std::endl;
                    if (projectileLog.is_open()) projectileLog << log << std::endl;
                    if (b.hp <= 0) { b.hp = 0; b.selected = false; b.shape.setFillColor(sf::Color(80,80,80)); }
                }
                p.alive = false;
                continue;
            }

            // no hit: move to end and only log out-of-bounds when the projectile is being destroyed
            p.shape.setPosition(end);
            const float margin = 200.f;
            sf::Vector2f pos = p.shape.getPosition();
            if (pos.x < -margin || pos.x > MAP_WIDTH + margin || pos.y < -margin || pos.y > MAP_HEIGHT + margin) {
                std::string log = std::string("Projectile out of bounds: owner=") + std::to_string(p.ownerFaction) + std::string(" pos=(") + fmt(pos.x) + std::string(",") + fmt(pos.y) + std::string(")");
                std::cout << log << std::endl;
                if (projectileLog.is_open()) projectileLog << log << std::endl;
                p.alive = false;
            }
        }

        // remove dead projectiles
        projectiles.erase(std::remove_if(projectiles.begin(), projectiles.end(), [](const Projectile &p){ return !p.alive; }), projectiles.end());

        // update explosions
        for (auto &ex : explosions) {
            ex.lifetime -= dt;
            if (ex.lifetime <= 0.f) ex.alive = false;
        }
        explosions.erase(std::remove_if(explosions.begin(), explosions.end(), [](const Explosion &e){ return !e.alive; }), explosions.end());

        // update laser beams
        for (auto &lb : laserBeams) {
            lb.lifetime -= dt;
            if (lb.lifetime <= 0.f) lb.alive = false;
        }
        laserBeams.erase(std::remove_if(laserBeams.begin(), laserBeams.end(), [](const LaserBeam &lb){ return !lb.alive; }), laserBeams.end());

        // remove dead units (hp <= 0) and clean up references
        units.erase(std::remove_if(units.begin(), units.end(), [](const Unit &u){ return u.hp <= 0; }), units.end());
        // prune squads to remove references to removed unit ids
        for (auto &sq : squads) {
            sq.members.erase(std::remove_if(sq.members.begin(), sq.members.end(), [&](int id){ return findUnitIndexById(id) == -1; }), sq.members.end());
        }
        // prune assigned builders in buildJobs
        for (auto &job : buildJobs) {
            job.assignedBuilders.erase(std::remove_if(job.assignedBuilders.begin(), job.assignedBuilders.end(), [&](int id){ return findUnitIndexById(id) == -1; }), job.assignedBuilders.end());
        }
        // remove destroyed buildings (hp <= 0) and clear selections
        buildings.erase(std::remove_if(buildings.begin(), buildings.end(), [](const Building &b){ return b.hp <= 0; }), buildings.end());

        window.clear(sf::Color(50, 50, 50));
        window.setView(view);
        // draw map background
        window.draw(mapBg);
        // draw river and bridge
        sf::RectangleShape riverShape(sf::Vector2f(RIVER_RECT.size.x, RIVER_RECT.size.y));
        riverShape.setPosition(sf::Vector2f(RIVER_RECT.position.x, RIVER_RECT.position.y));
        riverShape.setFillColor(sf::Color(40, 100, 200));
        riverShape.setOutlineColor(sf::Color(30, 80, 160));
        riverShape.setOutlineThickness(2.f);
        window.draw(riverShape);
        sf::RectangleShape bridgeShape(sf::Vector2f(BRIDGE_RECT.size.x, BRIDGE_RECT.size.y));
        bridgeShape.setPosition(sf::Vector2f(BRIDGE_RECT.position.x, BRIDGE_RECT.position.y));
        bridgeShape.setFillColor(sf::Color(150, 120, 80));
        bridgeShape.setOutlineColor(sf::Color(120, 90, 60));
        bridgeShape.setOutlineThickness(1.f);
        window.draw(bridgeShape);
        // draw simple planks across the bridge to make it visually continuous
        int plankCount = static_cast<int>(BRIDGE_RECT.size.x / 40.f);
        float plankW = BRIDGE_RECT.size.x / static_cast<float>(std::max(1, plankCount));
        for (int i = 0; i < plankCount; ++i) {
            sf::RectangleShape plank(sf::Vector2f(plankW - 4.f, BRIDGE_RECT.size.y - 8.f));
            plank.setFillColor(sf::Color(170, 130, 90));
            plank.setPosition(sf::Vector2f(BRIDGE_RECT.position.x + i * plankW + 2.f, BRIDGE_RECT.position.y + 4.f));
            window.draw(plank);
        }

        // 绘制矿石节点（世界视图下）
        for (const auto &on : oreNodes) {
            window.draw(on.shape);
        }

        int gridSize = 64;
        sf::Vector2f tl = window.mapPixelToCoords(sf::Vector2i(0, 0), view);
        sf::Vector2f br = window.mapPixelToCoords(sf::Vector2i(static_cast<int>(winW), static_cast<int>(winH)), view);
        float drawMinX = std::max(tl.x, 0.f);
        float drawMaxX = std::min(br.x, MAP_WIDTH);
        float drawMinY = std::max(tl.y, 0.f);
        float drawMaxY = std::min(br.y, MAP_HEIGHT);
        int startX = static_cast<int>(std::floor(drawMinX / gridSize)) * gridSize;
        int startY = static_cast<int>(std::floor(drawMinY / gridSize)) * gridSize;
        for (int x = startX; x <= static_cast<int>(drawMaxX); x += gridSize) {
            sf::Vertex line[] = { {{static_cast<float>(x), drawMinY}, sf::Color(80,80,80)},
                                  {{static_cast<float>(x), drawMaxY}, sf::Color(80,80,80)} };
            window.draw(line, 2, sf::PrimitiveType::Lines);
        }
        for (int y = startY; y <= static_cast<int>(drawMaxY); y += gridSize) {
            sf::Vertex line[] = { {{drawMinX, static_cast<float>(y)}, sf::Color(80,80,80)},
                                  {{drawMaxX, static_cast<float>(y)}, sf::Color(80,80,80)} };
            window.draw(line, 2, sf::PrimitiveType::Lines);
        }

        // 先绘制建筑（底层），并绘制生产进度条与选中建筑的操作按钮
        for (auto &b : buildings) {
            // 高亮选中建筑
            b.shape.setOutlineColor(b.selected ? sf::Color::Yellow : sf::Color::Black);
            window.draw(b.shape);
            // draw building HP bar
            float bw = b.shape.getSize().x;
            float bh = 6.f;
            sf::Vector2f hpTopLeft = b.shape.getPosition() - sf::Vector2f(bw/2.f, b.shape.getSize().y/2.f + 20.f);
            sf::RectangleShape hpBg(sf::Vector2f(bw, bh));
            hpBg.setFillColor(sf::Color(60,60,60));
            hpBg.setPosition(hpTopLeft);
            float hpRatio = 0.f;
            if (b.maxHp > 0) hpRatio = std::max(0.f, std::min(1.f, static_cast<float>(b.hp) / static_cast<float>(b.maxHp)));
            sf::RectangleShape hpFg(sf::Vector2f(bw * hpRatio, bh));
            hpFg.setPosition(hpTopLeft);
            hpFg.setFillColor(b.faction == 1 ? sf::Color(100,160,240) : (b.faction == 3 ? sf::Color(80,200,120) : (b.faction == 4 ? sf::Color(240,160,40) : sf::Color(220,80,80))));
            window.draw(hpBg);
            window.draw(hpFg);
            float w = b.shape.getSize().x;
            float h = 6.f;
            sf::Vector2f topLeft = b.shape.getPosition() - sf::Vector2f(b.shape.getSize().x / 2.f, b.shape.getSize().y / 2.f + 12.f);
            sf::RectangleShape bg(sf::Vector2f(w, h));
            bg.setFillColor(sf::Color(60, 60, 60));
            bg.setPosition(topLeft);
            // 若建筑有队列，显示当前队列项的进度
            float ratio = 0.f;
            if (!b.buildQueue.empty()) {
                int ft = b.buildQueue.front();
                float bt = unitTypes[ft].buildTime;
                if (bt > 0.f) ratio = std::min(1.f, b.buildProgress / bt);
            }
            sf::RectangleShape fg(sf::Vector2f(ratio * w, h));
            fg.setFillColor(sf::Color(120, 220, 120));
            fg.setPosition(topLeft);
            window.draw(bg);
            window.draw(fg);

            // For AI buildings, draw queue size and progress as text above the building
            if (b.faction != 1) {
                std::string s = std::string("Q:") + std::to_string(static_cast<int>(b.buildQueue.size())) + std::string(" P:") + fmt(b.buildProgress);
                sf::Text info(font, s, 12);
                info.setFillColor(sf::Color::White);
                sf::Vector2f infoPos = b.shape.getPosition() - sf::Vector2f(w/2.f, b.shape.getSize().y/2.f + 36.f);
                info.setPosition(infoPos);
                window.draw(info);
            }

            // 建造按钮已移动至左侧面板；此处不再绘制建筑上方按钮
        }

        for (auto &u : units) {
            sf::Vector2f upos = u.shape.getPosition();
            float urad = u.shape.getRadius();
            // drop shadow
            sf::CircleShape shadow(urad * 0.85f);
            shadow.setPointCount(16);
            shadow.setOrigin(sf::Vector2f(shadow.getRadius(), shadow.getRadius()));
            shadow.setPosition(upos + sf::Vector2f(2.f, 3.f));
            shadow.setFillColor(sf::Color(0, 0, 0, 55));
            window.draw(shadow);
            // selection ring
            if (u.selected) {
                sf::CircleShape ring(urad + 6.f);
                ring.setPointCount(24);
                ring.setOrigin(sf::Vector2f(ring.getRadius(), ring.getRadius()));
                ring.setPosition(upos);
                ring.setFillColor(sf::Color(0, 0, 0, 0));
                ring.setOutlineThickness(2.f);
                ring.setOutlineColor(sf::Color(255, 230, 50, 220));
                window.draw(ring);
            }
            // outline: bright yellow when selected, faction colour otherwise
            u.shape.setOutlineColor(u.selected ? sf::Color(255, 230, 50)
                                   : (u.faction == 1 ? sf::Color(20, 35, 110) : (u.faction == 3 ? sf::Color(10, 80, 10) : (u.faction == 4 ? sf::Color(100, 50, 0) : sf::Color(90, 10, 10)))));
            window.draw(u.shape);
            // direction arrow for moving non-turret units
            if (u.moving && !isStaticStructureType(u.type) && u.pathIndex < u.path.size()) {
                sf::Vector2f goal = u.path[u.pathIndex];
                sf::Vector2f dir = goal - upos;
                float dlen = std::hypot(dir.x, dir.y);
                if (dlen > 1.f) {
                    dir /= dlen;
                    sf::Vector2f perp(-dir.y, dir.x);
                    sf::Vector2f tip = upos + dir * (urad + 8.f);
                    sf::Vector2f bl  = upos + dir * (urad + 1.f) + perp * 5.f;
                    sf::Vector2f br  = upos + dir * (urad + 1.f) - perp * 5.f;
                    sf::Color ac = (u.faction == 1) ? sf::Color(200, 240, 255, 200) : (u.faction == 3 ? sf::Color(150, 255, 180, 200) : (u.faction == 4 ? sf::Color(255, 220, 100, 200) : sf::Color(255, 200, 180, 200)));
                    sf::Vertex arr[] = {
                        {sf::Vector2f(tip.x, tip.y), ac},
                        {sf::Vector2f(bl.x,  bl.y),  ac},
                        {sf::Vector2f(br.x,  br.y),  ac}
                    };
                    window.draw(arr, 3, sf::PrimitiveType::Triangles);
                }
            }
            // turret/artillery/missile/sniper/assault: draw weapon pointing toward nearest enemy
            if (u.type == TURRET_TYPE || u.type == ARTILLERY_TYPE || u.type == MISSILE_TRUCK_TYPE || u.type == SNIPER_TRUCK_TYPE || u.type == ASSAULT_TANK_TYPE ||
                u.type == MACHINE_GUN_TOWER_TYPE || u.type == MISSILE_SILO_TYPE || u.type == LASER_TOWER_TYPE) {
                sf::Vector2f barDir(1.f, 0.f);
                float minD = std::numeric_limits<float>::max();
                for (const auto &oth : units) {
                    if (getTeam(oth.faction) != getTeam(u.faction)) {
                        sf::Vector2f d = oth.shape.getPosition() - upos;
                        float dd = std::hypot(d.x, d.y);
                        if (dd > 0.f && dd < minD) { minD = dd; barDir = d / dd; }
                    }
                }
                sf::Color weaponColor = u.faction == 1 ? sf::Color(50, 70, 140) : (u.faction == 3 ? sf::Color(30, 100, 50) : (u.faction == 4 ? sf::Color(140, 80, 10) : sf::Color(120, 25, 25)));
                float angle = std::atan2(barDir.y, barDir.x) * 180.f / 3.14159265f;
                if (u.type == MISSILE_TRUCK_TYPE || u.type == MISSILE_SILO_TYPE) {
                    sf::Vector2f perp(-barDir.y, barDir.x);
                    for (int si = 0; si < 2; ++si) {
                        float side = (si == 0) ? -1.f : 1.f;
                        float tubeLen = (u.type == MISSILE_SILO_TYPE) ? urad + 18.f : urad + 14.f;
                        float tubeW = (u.type == MISSILE_SILO_TYPE) ? 6.f : 4.5f;
                        sf::RectangleShape tube(sf::Vector2f(tubeLen, tubeW));
                        tube.setOrigin(sf::Vector2f(0.f, tubeW / 2.f));
                        tube.setPosition(upos - barDir * (urad * 0.65f) + perp * (side * (u.type == MISSILE_SILO_TYPE ? 7.f : 5.5f)));
                        tube.setRotation(sf::degrees(angle));
                        tube.setFillColor(weaponColor);
                        window.draw(tube);
                    }
                } else {
                    float blen = (u.type == ARTILLERY_TYPE) ? urad + 18.f : (u.type == SNIPER_TRUCK_TYPE ? urad + 22.f : (u.type == ASSAULT_TANK_TYPE ? urad + 13.f : (u.type == LASER_TOWER_TYPE ? urad + 16.f : urad + 10.f)));
                    float bwid = (u.type == ARTILLERY_TYPE) ? 5.5f : (u.type == SNIPER_TRUCK_TYPE ? 2.5f : (u.type == ASSAULT_TANK_TYPE ? 6.f : (u.type == MACHINE_GUN_TOWER_TYPE ? 3.f : 3.5f)));
                    sf::RectangleShape barrel(sf::Vector2f(blen, bwid));
                    barrel.setOrigin(sf::Vector2f(0.f, bwid / 2.f));
                    barrel.setPosition(upos);
                    barrel.setRotation(sf::degrees(angle));
                    barrel.setFillColor(weaponColor);
                    window.draw(barrel);
                }
            }
            if (u.type == REPAIR_TRUCK_TYPE || u.type == REPAIR_STATION_TYPE) {
                sf::Color repairCol = sf::Color(220, 255, 230);
                sf::RectangleShape vbar(sf::Vector2f(4.f, urad * 1.35f));
                vbar.setOrigin(sf::Vector2f(2.f, urad * 0.675f));
                vbar.setPosition(upos);
                vbar.setFillColor(repairCol);
                window.draw(vbar);
                sf::RectangleShape hbar(sf::Vector2f(urad * 1.35f, 4.f));
                hbar.setOrigin(sf::Vector2f(urad * 0.675f, 2.f));
                hbar.setPosition(upos);
                hbar.setFillColor(repairCol);
                window.draw(hbar);
            }
            // 采矿机：绘制金色齿轮标记
            if (u.type == MINING_MACHINE_TYPE) {
                sf::Color miningCol = sf::Color(255, 215, 0);
                sf::RectangleShape mvbar(sf::Vector2f(4.f, urad * 1.2f));
                mvbar.setOrigin(sf::Vector2f(2.f, urad * 0.6f));
                mvbar.setPosition(upos);
                mvbar.setFillColor(miningCol);
                mvbar.setRotation(sf::degrees(45.f));
                window.draw(mvbar);
                sf::RectangleShape mhbar(sf::Vector2f(urad * 1.2f, 4.f));
                mhbar.setOrigin(sf::Vector2f(urad * 0.6f, 2.f));
                mhbar.setPosition(upos);
                mhbar.setFillColor(miningCol);
                mhbar.setRotation(sf::degrees(45.f));
                window.draw(mhbar);
            }
            // HP bar: green -> yellow -> red gradient
            float barW = urad * 2.f;
            float barH = 5.f;
            sf::Vector2f hpTL = upos - sf::Vector2f(barW / 2.f, urad + 13.f);
            sf::RectangleShape barBg(sf::Vector2f(barW, barH));
            barBg.setPosition(hpTL);
            barBg.setFillColor(sf::Color(40, 40, 40, 180));
            window.draw(barBg);
            float hpRatio = 0.f;
            if (u.maxHp > 0) hpRatio = std::max(0.f, std::min(1.f, static_cast<float>(u.hp) / static_cast<float>(u.maxHp)));
            sf::RectangleShape barFg(sf::Vector2f(barW * hpRatio, barH));
            barFg.setPosition(hpTL);
            sf::Color hpCol;
            if (hpRatio > 0.5f)
                hpCol = sf::Color(static_cast<uint8_t>(255.f * (1.f - hpRatio) * 2.f), 220, 40);
            else
                hpCol = sf::Color(255, static_cast<uint8_t>(255.f * hpRatio * 2.f), 40);
            barFg.setFillColor(hpCol);
            window.draw(barFg);
        }

        // 放置模式：在世界视图绘制预览与范围（基于第一个被选中建造机器人）
        if (placementActive && placementType >= 0 && placementType < static_cast<int>(unitTypes.size())) {
            sf::Vector2i mp = sf::Mouse::getPosition(window);
            sf::Vector2f worldPos = window.mapPixelToCoords(mp, view);
            float r = unitTypes[placementType].radius;
            sf::CircleShape ghost(r);
            ghost.setOrigin(sf::Vector2f(r, r));
            ghost.setPosition(worldPos);
            sf::Color base = unitTypes[placementType].color;
            ghost.setFillColor(sf::Color(base.r, base.g, base.b, 120));
            ghost.setOutlineThickness(2.f);
            bool ok = false;
            if (!placementAssignedBuilders.empty()) {
                int bid = placementAssignedBuilders.front();
                int bidx = findUnitIndexById(bid);
                if (bidx >= 0) {
                    sf::Vector2f bp = units[bidx].shape.getPosition();
                    float d = std::hypot(worldPos.x - bp.x, worldPos.y - bp.y);
                    ok = (d <= static_cast<float>(PLACEMENT_MAX_CELLS) * GRID_CELL_SIZE);
                    // 如果距离合法，再检查是否与建筑重叠
                    if (ok) {
                        for (const auto &bld : buildings) {
                            sf::FloatRect gb = bld.shape.getGlobalBounds();
                            sf::FloatRect inflated(sf::Vector2f(gb.position.x - r, gb.position.y - r),
                                                   sf::Vector2f(gb.size.x + 2.f * r, gb.size.y + 2.f * r));
                            if (inflated.contains(worldPos)) { ok = false; break; }
                        }
                    }
                    // 采矿机额外检查：是否在矿石节点附近
                    if (ok && placementType == MINING_MACHINE_TYPE) {
                        bool nearOre = false;
                        for (const auto &on : oreNodes) {
                            float od = std::hypot(worldPos.x - on.pos.x, worldPos.y - on.pos.y);
                            if (od <= 3.f * GRID_CELL_SIZE) { nearOre = true; break; }
                        }
                        ok = nearOre;
                    }
                    // draw allowed radius
                    sf::CircleShape range(static_cast<float>(PLACEMENT_MAX_CELLS) * GRID_CELL_SIZE);
                    range.setOrigin(sf::Vector2f(range.getRadius(), range.getRadius()));
                    range.setPosition(bp);
                    range.setFillColor(sf::Color(0,0,0,0));
                    range.setOutlineColor(sf::Color(160,160,160,80));
                    range.setOutlineThickness(2.f);
                    window.draw(range);
                }
            }
            ghost.setOutlineColor(ok ? sf::Color::Green : sf::Color::Red);
            window.draw(ghost);
            if (fontLoaded) {
                std::string hint = ok ? "左键: 放置 (合法)  Esc: 取消" : (placementType == MINING_MACHINE_TYPE ? "左键: 放置 (需靠近矿石)  Esc: 取消" : "左键: 放置 (距离过远或与建筑重叠)  Esc: 取消");
                sf::Text t(font, sf::String::fromUtf8(hint.begin(), hint.end()), 14);
                t.setFillColor(sf::Color::White);
                sf::Vector2f pos = worldPos + sf::Vector2f(12.f, -12.f);
                t.setPosition(pos);
                window.draw(t);
            }
        }

        if (selecting) {
            sf::Vector2i current = sf::Mouse::getPosition(window);
            int left = std::min(selectStart.x, current.x);
            int top = std::min(selectStart.y, current.y);
            int width = std::abs(current.x - selectStart.x);
            int height = std::abs(current.y - selectStart.y);
            selectRect.setPosition(window.mapPixelToCoords(sf::Vector2i(left, top), view));
            sf::Vector2f brp = window.mapPixelToCoords(sf::Vector2i(left + width, top + height), view);
            sf::Vector2f pos = selectRect.getPosition();
            selectRect.setSize(sf::Vector2f(std::abs(brp.x - pos.x), std::abs(brp.y - pos.y)));
            window.draw(selectRect);
        }

        // draw explosions
        for (auto &ex : explosions) {
            float progress = 1.f - ex.lifetime / ex.maxLifetime; // 0=刚产生, 1=消失
            float curR = ex.maxRadius * progress;
            if (curR < 1.f) curR = 1.f;
            auto fa = [](float base, float prog) -> uint8_t {
                return static_cast<uint8_t>(base * (1.f - prog));
            };
            // 外圈冲击波环
            sf::CircleShape ring(curR);
            ring.setPointCount(40);
            ring.setOrigin(sf::Vector2f(curR, curR));
            ring.setPosition(ex.pos);
            ring.setFillColor(sf::Color(0, 0, 0, 0));
            ring.setOutlineThickness(5.f);
            ring.setOutlineColor(sf::Color(255, 200, 80, fa(180.f, progress)));
            window.draw(ring);
            // 中层橙红火焰圆
            float fr = curR * 0.65f;
            if (fr > 1.f) {
                sf::CircleShape fire(fr);
                fire.setPointCount(24);
                fire.setOrigin(sf::Vector2f(fr, fr));
                fire.setPosition(ex.pos);
                fire.setFillColor(sf::Color(255, static_cast<uint8_t>(100.f * (1.f - progress)), 0, fa(200.f, progress)));
                window.draw(fire);
            }
            // 内核白色闪光（仅前半段显示）
            if (progress < 0.45f) {
                float wr = curR * 0.28f;
                if (wr > 1.f) {
                    sf::CircleShape core(wr);
                    core.setPointCount(16);
                    core.setOrigin(sf::Vector2f(wr, wr));
                    core.setPosition(ex.pos);
                    float coreAlpha = 255.f * (0.45f - progress) / 0.45f;
                    core.setFillColor(sf::Color(255, 245, 200, static_cast<uint8_t>(coreAlpha)));
                    window.draw(core);
                }
            }
        }

        // draw projectiles
        for (auto &p : projectiles) if (p.alive) window.draw(p.shape);

        // draw anti-air laser beams
        for (auto &lb : laserBeams) {
            float alphaRatio = (lb.maxLifetime > 0.f) ? std::max(0.f, std::min(1.f, lb.lifetime / lb.maxLifetime)) : 0.f;
            sf::Color lc(120, 220, 255, static_cast<uint8_t>(220.f * alphaRatio));
            sf::Vertex line[] = {
                {lb.start, lc},
                {lb.end, lc}
            };
            window.draw(line, 2, sf::PrimitiveType::Lines);
        }

        // 切换到默认视图绘制左侧固定建造面板（屏幕坐标）
        sf::View uiView = window.getDefaultView();
        window.setView(uiView);
        sf::RectangleShape panelBg(sf::Vector2f(panelW, winH - 16.f));
        panelBg.setPosition(sf::Vector2f(panelX - 4.f, panelY - 4.f));
        panelBg.setFillColor(sf::Color(40, 40, 40, 220));
        panelBg.setOutlineColor(sf::Color(20,20,20));
        panelBg.setOutlineThickness(1.f);
        window.draw(panelBg);

        int selBuilding = -1;
        for (size_t bi = 0; bi < buildings.size(); ++bi) if (buildings[bi].selected) { selBuilding = static_cast<int>(bi); break; }

        buildPanelScroll = std::clamp(buildPanelScroll, 0.f, maxBuildPanelScroll());
        float panelVisibleTop = panelY;
        float panelVisibleBottom = panelY + static_cast<float>(winH) - 16.f;
        for (size_t menuRow = 0; menuRow < buildMenuTypes.size(); ++menuRow) {
            int t = buildMenuTypes[menuRow];
            float y = panelY + static_cast<float>(menuRow) * (btnH + btnSpacing) - buildPanelScroll;
            if (y + btnH < panelVisibleTop || y > panelVisibleBottom) continue;
            sf::RectangleShape btn(sf::Vector2f(panelW - 16.f, btnH));
            btn.setPosition(sf::Vector2f(panelX + 8.f, y));
            btn.setFillColor(sf::Color(70, 130, 180));
            btn.setOutlineColor(sf::Color::Black);
            btn.setOutlineThickness(1.f);
            window.draw(btn);

            // icon
            sf::CircleShape icon(unitTypes[t].radius);
            icon.setOrigin(sf::Vector2f(unitTypes[t].radius, unitTypes[t].radius));
            icon.setFillColor(unitTypes[t].color);
            icon.setPosition(sf::Vector2f(panelX + 8.f + 18.f, y + btnH/2.f));
            window.draw(icon);

            if (fontLoaded) {
                sf::Text nameTxt(font, sf::String::fromUtf8(unitTypes[t].name.begin(), unitTypes[t].name.end()), 14);
                nameTxt.setFillColor(sf::Color::White);
                nameTxt.setPosition(sf::Vector2f(panelX + 8.f + 40.f, y + 6.f));
                window.draw(nameTxt);

                std::string stats = "T:" + fmt(unitTypes[t].buildTime) + "s C:" + std::to_string(unitTypes[t].cost);
                sf::Text statsTxt(font, sf::String::fromUtf8(stats.begin(), stats.end()), 11);
                statsTxt.setFillColor(sf::Color(230, 230, 230));
                statsTxt.setPosition(sf::Vector2f(panelX + 8.f + 40.f, y + 28.f));
                window.draw(statsTxt);

                // 显示队列计数（优先显示选中建筑队列，否则显示全局队列）
                int displayCount = 0;
                if (selBuilding >= 0) {
                    // 仅显示玩家建筑(faction==1)队列数
                    if (buildings[selBuilding].faction == 1) {
                        for (int q : buildings[selBuilding].buildQueue) if (q == t) displayCount++;
                    }
                } else {
                    // 没有选中建筑，统计玩家建筑队列中该类型的数量
                    for (auto &bb : buildings) if (bb.faction == 1) for (int q : bb.buildQueue) if (q == t) displayCount++;
                }
                int builderJobs = 0;
                for (auto &job : buildJobs) if (job.type == t) builderJobs += job.count;

                std::string cntStr = "Queued:" + std::to_string(displayCount);
                if (builderJobs > 0) cntStr += "  Builders:" + std::to_string(builderJobs);
                sf::Text cntTxt(font, sf::String::fromUtf8(cntStr.begin(), cntStr.end()), 11);
                cntTxt.setFillColor(sf::Color::White);
                cntTxt.setPosition(sf::Vector2f(panelX + 8.f + 140.f, y + 22.f));
                window.draw(cntTxt);
            }
        }

        float maxPanelScroll = maxBuildPanelScroll();
        if (maxPanelScroll > 0.f) {
            float trackH = static_cast<float>(winH) - 24.f;
            float contentH = static_cast<float>(buildMenuTypes.size()) * (btnH + btnSpacing);
            float thumbH = std::max(32.f, trackH * trackH / std::max(trackH, contentH));
            float thumbY = panelY + (trackH - thumbH) * (buildPanelScroll / maxPanelScroll);
            sf::RectangleShape track(sf::Vector2f(4.f, trackH));
            track.setPosition(sf::Vector2f(panelX + panelW - 8.f, panelY));
            track.setFillColor(sf::Color(15, 15, 15, 140));
            window.draw(track);
            sf::RectangleShape thumb(sf::Vector2f(4.f, thumbH));
            thumb.setPosition(sf::Vector2f(panelX + panelW - 8.f, thumbY));
            thumb.setFillColor(sf::Color(180, 180, 180, 190));
            window.draw(thumb);
        }

        // 信用点显示（左上角，建造面板上方）
        if (fontLoaded) {
            int playerFaction = 1;
            std::string credStr = "信用点: " + std::to_string(static_cast<int>(factionCredits[playerFaction]));
            sf::Text credText(font, credStr, 16);
            credText.setFillColor(sf::Color(255, 215, 0));
            credText.setPosition(sf::Vector2f(panelX + panelW + 12.f, 8.f));
            window.draw(credText);
        }

        // draw minimap (top-right) and zoom indicator
        const float miniW = 200.f, miniH = 150.f, miniMargin = 8.f;
        sf::Vector2f miniPos(static_cast<float>(winW) - miniW - miniMargin, miniMargin);
        sf::RectangleShape miniBg(sf::Vector2f(miniW, miniH));
        miniBg.setPosition(miniPos);
        miniBg.setFillColor(sf::Color(20,20,20,200));
        miniBg.setOutlineColor(sf::Color(80,80,80));
        miniBg.setOutlineThickness(1.f);
        window.draw(miniBg);

        float sx = miniW / MAP_WIDTH;
        float sy = miniH / MAP_HEIGHT;
        // draw ore nodes on minimap
        for (const auto &on : oreNodes) {
            sf::CircleShape c(1.5f);
            c.setOrigin(sf::Vector2f(1.5f, 1.5f));
            c.setPosition(miniPos + sf::Vector2f(on.pos.x * sx, on.pos.y * sy));
            if (on.occupyingFaction == 0)
                c.setFillColor(sf::Color(255, 215, 0));
            else if (on.occupyingFaction == 1)
                c.setFillColor(sf::Color(100, 160, 240));
            else if (on.occupyingFaction == 2)
                c.setFillColor(sf::Color(220, 80, 80));
            else if (on.occupyingFaction == 3)
                c.setFillColor(sf::Color(80, 200, 120));
            else
                c.setFillColor(sf::Color(240, 160, 40));
            window.draw(c);
        }
        // draw buildings
        for (auto &b : buildings) {
            sf::Vector2f p = b.shape.getPosition();
            sf::RectangleShape r(sf::Vector2f(6.f, 6.f)); r.setOrigin(sf::Vector2f(3.f, 3.f));
            r.setPosition(miniPos + sf::Vector2f(p.x * sx, p.y * sy));
            if      (b.faction == 1) r.setFillColor(sf::Color(100,160,240));
            else if (b.faction == 3) r.setFillColor(sf::Color(80,200,120));
            else if (b.faction == 4) r.setFillColor(sf::Color(240,160,40));
            else                     r.setFillColor(sf::Color(220,80,80));
            window.draw(r);
        }
        // draw units on minimap (color by faction)
        for (auto &u : units) {
            sf::Vector2f p = u.shape.getPosition();
            sf::CircleShape c(2.f); c.setOrigin(sf::Vector2f(2.f, 2.f));
            c.setPosition(miniPos + sf::Vector2f(p.x * sx, p.y * sy));
            if      (u.faction == 1) c.setFillColor(sf::Color(100,160,240));
            else if (u.faction == 3) c.setFillColor(sf::Color(80,200,120));
            else if (u.faction == 4) c.setFillColor(sf::Color(240,160,40));
            else                     c.setFillColor(sf::Color(220,80,80));
            window.draw(c);
        }
        // draw viewport rect on minimap
        sf::Vector2f vctr = view.getCenter();
        sf::Vector2f vsz = view.getSize();
        sf::Vector2f topLeft = vctr - vsz * 0.5f;
        sf::RectangleShape vpRect(sf::Vector2f(vsz.x * sx, vsz.y * sy));
        vpRect.setPosition(miniPos + sf::Vector2f(topLeft.x * sx, topLeft.y * sy));
        vpRect.setFillColor(sf::Color(0,0,0,0));
        vpRect.setOutlineColor(sf::Color::Cyan);
        vpRect.setOutlineThickness(1.f);
        window.draw(vpRect);

        // zoom indicator
        if (fontLoaded) {
            std::string ztxt = "缩放:" + fmt(currentZoom * 100.f) + "%";
            sf::Text zText(font, sf::String::fromUtf8(ztxt.begin(), ztxt.end()), 14);
            zText.setFillColor(sf::Color::White);
            zText.setPosition(sf::Vector2f(static_cast<float>(winW) * 0.5f - 40.f, 8.f));
            window.draw(zText);
            // AI startup countdown and pause indicator
            if (aiStartTimer < AI_START_DELAY) {
                float remain = std::max(0.f, AI_START_DELAY - aiStartTimer);
                std::string ac = "AI激活倒计时: " + fmt(remain) + "s";
                sf::Text at(font, sf::String::fromUtf8(ac.begin(), ac.end()), 14);
                at.setFillColor(sf::Color::White);
                at.setPosition(sf::Vector2f(panelX + panelW + 12.f, 30.f));
                window.draw(at);
            }
            // 显示金币图标在信用点旁
            std::string credStr = "信用点: " + std::to_string(static_cast<int>(factionCredits[1]));
            sf::Text credText(font, credStr, 16);
            credText.setFillColor(sf::Color(255, 215, 0));
            credText.setPosition(sf::Vector2f(panelX + panelW + 12.f, 8.f));
            window.draw(credText);
            if (paused) {
                sf::Text pText(font, "暂停", 48);
                pText.setFillColor(sf::Color::Yellow);
                sf::FloatRect bb = pText.getLocalBounds();
                pText.setOrigin(sf::Vector2f(bb.size.x / 2.f, bb.size.y / 2.f));
                pText.setPosition(sf::Vector2f(static_cast<float>(winW) / 2.f, static_cast<float>(winH) / 2.f));
                window.draw(pText);
            }
        }

        window.display();
    }

    return 0;
}
