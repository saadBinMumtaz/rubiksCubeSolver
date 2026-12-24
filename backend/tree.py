# Search Tree Node and Path Rebuilding
# Used by BFS (and Two-Way BFS) to link every discovered cube state back to its parent.
# - Each node stores state, parent, move, depth, and children.
# - Instead of copying the entire move list into every node, rebuildPath(node) walks
#   backward through parent links from the goal node to the root and reverses the moves.
class TreeNode:
    def __init__(self, state, parent=None, move=None):
        self.state = state
        self.parent = parent
        self.move = move
        self.children = []

        # Root starts at depth 0; every child is one move deeper
        if parent is None:
            self.depth = 0
        else:
            self.depth = parent.depth + 1

    # Check if this node is the starting cube state
    def isRoot(self):
        return self.parent is None

    # Create a child node reached by applying move from this node
    def addChild(self, state, move):
        child = TreeNode(state, parent=self, move=move)
        self.children.append(child)
        return child

    # Return all child nodes linked from this node
    def getChildren(self):
        return self.children


# Walk backward from a goal node to the root and return moves in forward order
def rebuildPath(node):
    moves = []
    current = node

    while current is not None and current.parent is not None:
        moves.append(current.move)
        current = current.parent

    moves.reverse()
    return moves


# Walk backward from a goal node to the root and return states in forward order
def rebuildStates(node):
    states = []
    current = node

    while current is not None:
        states.append(current.state)
        current = current.parent

    states.reverse()
    return states


if __name__ == "__main__":
    root = TreeNode("START")
    assert root.isRoot()
    assert root.depth == 0
    assert root.move is None
    assert root.getChildren() == []

    childU = root.addChild("AFTER_U", "U")
    childR = root.addChild("AFTER_R", "R")
    assert not childU.isRoot()
    assert childU.parent is root
    assert childU.move == "U"
    assert childU.depth == 1
    assert len(root.getChildren()) == 2

    grandChild = childU.addChild("AFTER_U_R", "R")
    assert grandChild.parent is childU
    assert grandChild.depth == 2
    assert grandChild.move == "R"
    assert childR.getChildren() == []

    # Check rebuilding moves and states from different tree depths
    goal = grandChild.addChild("SOLVED", "F'")
    assert rebuildPath(root) == []
    assert rebuildPath(childR) == ["R"]
    assert rebuildPath(goal) == ["U", "R", "F'"]
    assert rebuildStates(root) == ["START"]
    assert rebuildStates(goal) == ["START", "AFTER_U", "AFTER_U_R", "SOLVED"]

    print("TreeNode and path rebuild checks OK")
